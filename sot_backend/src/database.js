import mysql from 'mysql2/promise'

export function createPool(databaseConfig) {
  const allowPublicKeyRetrieval =
    databaseConfig.allowPublicKeyRetrieval === true &&
    ['127.0.0.1', 'localhost', '::1'].includes(databaseConfig.host)

  return mysql.createPool({
    host: databaseConfig.host,
    port: databaseConfig.port,
    user: databaseConfig.user,
    password: databaseConfig.password,
    database: databaseConfig.database,
    ...(allowPublicKeyRetrieval ? { allowPublicKeyRetrieval: true } : {}),
    timezone: 'Z',
    waitForConnections: true,
    connectionLimit: databaseConfig.connectionLimit,
    queueLimit: 0,
    decimalNumbers: true,
    dateStrings: false,
  })
}
