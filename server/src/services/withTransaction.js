export async function withTransaction(pool, operation) {
  const client = await pool.connect()
  let releaseError
  let transactionStarted = false
  let failure
  let result
  try {
    await client.query('BEGIN')
    transactionStarted = true
    result = await operation(client)
    await client.query('COMMIT')
    transactionStarted = false
  } catch (error) {
    failure = error
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK')
      } catch (rollbackError) {
        error.rollbackError = rollbackError
        releaseError = rollbackError
      }
    }
  }
  try {
    client.release(releaseError)
  } catch (error) {
    if (failure) failure.releaseError = error
    else failure = error
  }
  if (failure) throw failure
  return result
}
