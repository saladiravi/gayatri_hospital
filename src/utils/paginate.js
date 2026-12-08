// page/limit from the query string -> SQL LIMIT/OFFSET, and the list response shape.
exports.page=(q={})=>{
    const page=Math.max(1,Number(q.page) || 1)
    const limit=Math.min(100,Math.max(1,Number(q.limit) || 25));
    return {page, limit,offset:(page-1) * limit};


}

exports.list=(rows,total,p)=>({__list:true,rows,meta:{page:p.page,limit:p.limit,total}})