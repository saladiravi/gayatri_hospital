const AppError=require("../../utils/appError");
const audit =require("../../utils/audit");
const pw=require("../../utils/password");
const {page,list} =require("../../utils/paginate");
const {matrix} =require("../../config/roles");
const {withTransaction} =require("../../db/pool");
const repo=require("./users.repo");


exports.create = async (input, admin) => {
    const passwordHash = await pw.hash(input.password);

    return withTransaction(async (c) => {

        // Get the next sequence number
        const lastUser = await repo.getLastSequence(c);

        const userSequenceId = (lastUser?.id || 0) + 1;

        // Generate formatted user ID
        const userId = `SGAH-ST${String(userSequenceId).padStart(3, "0")}`;

        const user = await repo.insert(
            {
                email: input.email,
                phnumber: input.phnumber,
                fullName: input.fullName,
                role: input.role,
                passwordHash,
                userSequenceId,
                userId
            },
            admin.id,
            c
        );

        await audit(
            c,
            admin,
            `CREATE_USER ${user.fullName} (${user.role})`,
            "users",
            user.id
        );

        return user;
    });
};

exports.list=async (q)=>{
    const p=page(q);
    const {rows,total} =await repo.list({...q,...p});
    return list(rows,total,p);

 }


exports.update=async(id,data,admin)=>
    withTransaction(async (c)=>{
        const target=await repo.findById(id,c);
        if(!target) throw new AppError(404,"USER_NOT_FOUND","User Not Found");


        const losingAdmin=
        target.role === "ADMIN" && 
        target.is_active &&
        (data.isActive === false || (data.role && data.role !== 'ADMIN'));
        if(losingAdmin){
            if(target.id ===admin.id && data.isActive === false)
                throw new AppError(
                    400,
                    "CANNOT_DEACTIVATE_SELF",
                    "You cannot deactivate your own account",
            );
            if((await repo.countOtherActiveAdmins(target.id,c))===0)
                throw new AppError(
            400,
        "LAST_ADMIN",
        "At least one active Admin must remain"
         );
        }

        const updated=await repo.update(id,data,c);
        if(data.isActive === false || data.role) await repo.revokeTokens(id,c);
        await audit(
            c,
            admin,
            `UPDATE_USER ${target.full_name} ${JSON.stringify(data)}`,
            "users",
            id,
        );
        return updated;
    });


    exports.resetpassword =async(id,{newPassword},admin)=>{
        const hash=await pw.hash(newPassword);
        return withTransaction(async(c)=>{
            const target=await repo.findById(id,c);
            if(!target) throw new AppError(404,"USER_NOT_FOUND","User Not Found");
            await repo.setPassword(id,hash,c);
            await repo.revokeTokens(id,c);
            await audit(c,admin,`RESET_PASSWORD ${target.usernam}`,"users",id);
            return {reset:true};
        })
    }

    exports.roleMatrix=()=>matrix;


    exports.deactivate = (id, admin) => exports.update(id, { isActive: false }, admin);
exports.activate   = (id, admin) => exports.update(id, { isActive: true }, admin);