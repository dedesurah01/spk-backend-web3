export async function withTransaction(db, operation) {
  const connection = await db.getConnection()
  let started = false

  try {
    await connection.query(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    )
    await connection.beginTransaction()
    started = true
    const result = await operation(connection)
    await connection.commit()
    started = false
    return result
  } catch (error) {
    if (started) {
      try {
        await connection.rollback()
      } catch (rollbackError) {
        console.error(
          `Database transaction rollback failed (${rollbackError.code || 'UNKNOWN'}).`,
        )
      }
    }
    throw error
  } finally {
    connection.release()
  }
}
