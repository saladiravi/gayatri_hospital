// Builds a safe UPDATE ... SET from the fields the client sent (PATCH).
// columnMap = { camelCaseField: 'sql_column' }  -> only mapped fields can ever be updated.
exports.buildUpdate = (table, id, data, columnMap, extraSet = '') => {
  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(columnMap)) {
    if (data[field] !== undefined) {
      values.push(data[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (!sets.length) return null;
  if (extraSet) sets.push(extraSet);
  values.push(id);
  return { text: `UPDATE ${table} SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING *`, values };
};
