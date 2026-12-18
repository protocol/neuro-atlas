/** PostgreSQL-WASM fixture with the same query/transaction boundary as the runtime pool. */
export function commentsDatabaseFixture(pg) {
  const wrap = db => ({query: async (sql, params = []) => {
    const result = await db.query(sql, params);
    return {rows:result.rows, rowCount:result.affectedRows ?? result.rows.length};
  }});
  return {...wrap(pg), transaction:run => pg.transaction(tx => run(wrap(tx)))};
}