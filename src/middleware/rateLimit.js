// Basic protection against too many requests (SRS: general limit + stricter login limit).
const rateLimit=require('express-rate-limit');
const config=require('../config');


const message={success:false,error:{code :'TOO_MANY_REQUESTS', message:'Too many requests, please try again later'}}

exports.loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: config.rate.loginMax, standardHeaders: true, legacyHeaders: false, message });
exports.apiLimiter = rateLimit({ windowMs: 60 * 1000, max: config.rate.apiMax, standardHeaders: true, legacyHeaders: false, message });
