const {cached}=require('../../utils/cache');
const repo=require('./dashboard.repo');

const r2=(n)=>Math.round(Number(n) *100)/100;

async function build() {
    const d=await repo.collect();
    const occupied=d.rooms.reduce((s,r)=>s+r.occupied,0);
    const total=d.rooms.reduce((s,r)=>s+r.total,0);
    const med=Object.fromEntries(d.medicines.map((m)=>[m.status,m.n]))
    const opdFees=r2(d.revenue.opd_fees),roomCharges=r2(d.revenue.room_charges);
    const a=d.attention,j=d.journey;

    const attention=[
        [j.pending_prescriptions,'prescription(s) waiting to be dispensed','pharmacy'],
        [a.therapy_unscheduled,'therapy order(s) waiting to be scheduled','panchakarma'],
        [a.urgent_labs,'urgent lab test(s) not reported','lab'],
        [a.no_vitals_today,'admitted patient(s) without vitals today','nursing'],
        [a.old_grievances,'grievance(s) waiting for doctor approval','discounts'],
        [a.open_incidents,'incident(s) not yet reviewed','quality'],
        [(med['out of stock'] || 0) +(med.Expired ||0 ),`medicine(s) out of stock or expired`,'pahrmacy'],
        [med['Expiring soon'] || 0,'medicine(s) expiring soon','pharmacy'],

    ].filter(([n])=>n>0).map(([count,message,screen])=>({count ,message,screen}));

    return {
        generatedAt:new Date().toISOString(),
        opd:{today:d.opd.today,newPatients:d.opd.new_patients,returnPatients:Math.max(0,d.opd.today-d.opd.new_patients),
            waiting:d.opd.waiting,consulting:d.opd.consulting,done:d.opd.done},
        
        ipd:{occupied,totalRooms:total,occupancyPercent:total ?r2((occupied/total) *100):0,byRoomType:d.rooms},
        revenueToday:{opdFees,roomCharges,total:r2(opdFees + roomCharges)},
        conversion30Days:{opdVisits:d.conversion.opd_visits,converted:d.conversion.converted,
            percent:d.conversion.opd_visits ? r2((d.conversion.converted/d.conversion.opd_visits) * 100):0},
            
        opdLoadByDoctor:d.load,topDiagnoses:d.diagnoses,nextInQueue:d.queue,upcomingAppointments:d.appointments,
        medicineAlerts:{outOfStock:med['Out of stock'] || 0,expiringSoon:med['Expiring soon'] || 0,expired:med.Expired ||0,lowStock :med['Low stock'] ||0},
        openInsuranceClaims:d.claims.open,
        journey:{registeredToday:j.registered_today,vitalsPending:j.vitals_pending,waitingForDoctor:j.waiting_for_doctor,
            testsAndMedicinesPending:j.pending_prescriptions+j.open_labs+j.open_therapies,admitted:j.admitted},

            attention,
    }
}

exports.summary=()=>cached('dashboard',30000,build);





 