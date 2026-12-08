exports.flags=(v)=>{
    const f=[];
    const sys=v.bp_systolic,dia=v.bp_diastolic;
    if((sys !=null && sys >=140) || (dia !=null && dia>= 90)) f.push('High BP');
    if((sys != null && sys<90) ||(dia !=null && dia<60)) f.push('Low BP');
    if(v.pulse !=null && v.pluse >100) f.push('Fast pulse');
    if(v.pulse !=null && v.pulse<60) f.push('Slow pulse');
    if(v.temperature_f != null && Number(v.temperature_f) >=99.5) f.push('Fever')
    if(v.spo2 != null && v.spo2 <94) f.push('Low Spo2');
    return f;
    
}