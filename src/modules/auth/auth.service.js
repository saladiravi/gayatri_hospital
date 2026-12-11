// Login rules: user must exist, be active, and the password must match the bcrypt hash.
// Every attempt (success or failure) is written to the audit log.
const bcrypt=require('bcrypt');
const AppError=require('../../utils/appError');
const audit=require('../../utils/audit');
const {signAccess}=require('../../utils/jwt');
const {withTransaction} =require('../../db/pool');
const repo=require('./auth.repo');

exports.login=async({username, password})=>{
    const user=await repo.findByUsername(username.toLowerCase());
    const ok=user && user.is_active && (await bcrypt.compare(password,user.password_hash));

    if(!ok){
            // same message for "no such user" and "wrong password" (do not help attackers)
    await withTransaction((c)=>
    audit(c,{id:user ? user.id:null,username,role:user ? user.role:null},
        'LOGIN_FAILED', 'users',user ? user.id :null));

        throw new AppError(400,'INVALID_CREDENTIALS','Invalid username or password');
        }
       
        await withTransaction(async(c)=>{
            await repo.touchLastLogin(user.id,c);
            await audit(c,user,'LOGIN','users',user.id);
        });

        return {
            accessToken:signAccess(user),
            user:{id:user.id,username:user.username,fullName:user.fullName,role:user.role},
        };
};


exports.loginemail = async ({ email, password }) => {
    const user = await repo.findByemail(email);

    const ok = user && user.is_active &&
        (await bcrypt.compare(password, user.password_hash));

    if (!ok) {
        await withTransaction(async (c) => {
            await audit(
                c,
                {
                    id: user ? user.id : null,
                    email,
                    role: user ? user.role : null
                },
                'LOGIN_FAILED',
                'users',
                user ? user.id : null
            );
        });

        throw new AppError(
            400,
            'INVALID_CREDENTIALS',
            'Invalid email or password'
        );
    }

    await withTransaction(async (c) => {
        await repo.touchLastLogin(user.id, c);
        await audit(c, user, 'LOGIN', 'users', user.id);
    });

    return {
        accessToken: signAccess(user),
        user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            role: user.role
        }
    };
};