const {z} =require('zod');


const login = z.object({
    body: z.object({
        email: z.string()
            .trim()
            .email('Invalid email format')
            .max(150),

        password: z.string()
            .min(1)
            .max(200),
    }).strict(),
});


module.exports={login}
