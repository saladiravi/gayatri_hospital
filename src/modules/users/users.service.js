const AppError=require("../../utils/appError");
const audit =require("../../utils/audit");
const pw=require("../../utils/password");
const {page,list} =require("../../utils/paginate");
const {matrix} =require("../../config/roles");
const {withTransaction} =require("../../db/pool");
const repo=require("./users.repo");


exports.create=async(input,admin)=>{
    const passwordHash=await pw.hash(input.password);
    return withTransaction(async(c)=>{
        if(await repo.findByUsername(input.username,c))
            throw new AppError(
            409,
            "USERNAME_TAKEN",
            `Username "${input.username}" is already used`
            );
    const user=await repo.insert(
        {
            username:input.username,
            email:input.email,
            phnumber:input.phnumber,
            fullName:input.fullName,
            role:input.role,
            passwordHash,
        },
        admin.id,
        c,
    );
    await audit(
        c,
        admin,
        `CREATE_USER ${user.username} (${user.role})`,
        "users",
        user.id,
    ) 
    return user;       
    })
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
            `UPDATE_USER ${target.username} ${JSON.stringify(data)}`,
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
