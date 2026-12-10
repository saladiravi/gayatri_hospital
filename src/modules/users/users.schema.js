const {z,id,paging,idParam}=require('../../utils/zodx');
const {ROLES} =require('../../config/roles');
 
const password=z.string().min(5,'password must be at least 5 characters').max(72);
const email = z.string()
  .trim()
  .email('Invalid email address')
  .optional()
  .or(z.literal(''));

const phnumber = z.string()
  .trim()
  .optional()
  .or(z.literal(''));
  
const createUser=z.object({
  body:z.object({
    fullName:z.string().trim().min(2,'full name is too short').max(100),
    username:z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{1,20}$/,'only letters,numbers,. _ - allowed (max 20'),
    role:z.enum(ROLES),
    email,
    phnumber,
    password,
  }).strict(),
})

const listUsers =z.object({
  query:z.object({
    q:z.string().trim().max(50).optional(),
    role:z.enum(ROLES).optional(),
    active:z.enum(['true','false']).optional(),
    ...paging,
  }),
});

const updateUser=z.object({
  params:z.object({id}),
  body:z.object({
    fullName:z.string().trim().min(2).max(100).optional(),
    role:z.enum(ROLES).optional(),
    email,
    phnumber,
    isActive:z.boolean().optional(),
  }).strict().refine((o) => Object.keys(o).length > 0,'send atleast one field'),
})


const resetPassword =z.object({
  params:z.object({ id }),
  body:z.object({newPassword:password}).strict(),
})
module.exports={createUser,listUsers,updateUser,resetPassword}