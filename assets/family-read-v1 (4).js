// Active-role filters for family screens. These do not replace database RLS.
export const isFamilyRole = role => role === 'student' || role === 'parent';
const empty = () => Promise.resolve({data:[]});

export function directFamilyRows(db, academy, uid, role, columns, activeOnly = false) {
  if (!academy || !uid || !isFamilyRole(role)) return empty();
  let q=db.from('students').select(columns).eq('academy_id',academy)
    .eq(role==='student'?'profile_id':'parent_id',uid);
  if (activeOnly) q=q.is('archived_at',null);
  return q;
}

// Fees previously included linked guardians under is_family_of. Preserve that
// already-allowed audience without including the same profile's staff/student role.
export async function billingFamilyIds(db,academy,uid,role) {
  if (!academy || !uid || !isFamilyRole(role)) return {data:[]};
  const [direct,linked]=await Promise.all([
    directFamilyRows(db,academy,uid,role,'id'),
    role==='parent' ? db.from('student_guardians').select('student_id').eq('academy_id',academy).eq('guardian_id',uid) : empty(),
  ]);
  if (direct.error) return direct;
  if (linked.error) return linked;
  return {data:[...new Set([...(direct.data||[]).map(x=>x.id),...(linked.data||[]).map(x=>x.student_id)].filter(Boolean))]};
}

export function scopedStudentFile(db,academy,id,uid,role) {
  if (!academy || !id || !uid || !role) return Promise.resolve({data:null});
  let q=db.from('students').select('*').eq('id',id).eq('academy_id',academy);
  if (isFamilyRole(role)) q=q.eq(role==='student'?'profile_id':'parent_id',uid);
  return q.maybeSingle();
}
