const {z} =require('zod');

const login=z.object({
    body:z.object({
        username:z.string().trim().min(1).max(20),
        password:z.string().min(1).max(200),

    }).strict(),
});

module.exports={login}
