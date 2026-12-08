// guard(roles) = authenticate + authorize in one: "valid JWT, and one of these roles".
// Used on EVERY protected route so a missing guard is easy to spot in review.
const authenticate=require('./authenticate');
const authorize=require('./authorize');

module.exports=(roles)=>[authenticate,authorize(...roles)];
