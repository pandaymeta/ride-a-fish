// Local Creator Hub/SDK preview compatibility; this file is not scene runtime code.
// The older mini-comms relay constructs partial protobuf packets. Newer protocol
// encoders require default arrays, including recipients, to be initialized.
const fs = require('node:fs')
const path = require('node:path')

let relayPath
try {
  relayPath = require.resolve('@dcl/mini-comms/dist/adapters/rooms.js', { paths: [path.join(__dirname, '..')] })
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
  console.log('[preview-comms] No local mini-comms relay installed; nothing to repair.')
  process.exit(0)
}

const source = fs.readFileSync(relayPath, 'utf8')
const oldCall = 'proto.WsPacket.encode(packet, writer);'
const safeCall = 'proto.WsPacket.encode(proto.WsPacket.fromPartial(packet), writer);'
if (source.includes(safeCall)) {
  console.log('[preview-comms] Packet defaults compatibility fix is already installed.')
} else if (source.split(oldCall).length === 2) {
  fs.writeFileSync(relayPath, source.replace(oldCall, safeCall))
  console.log('[preview-comms] Repaired packet defaults in the local mini-comms relay.')
} else {
  console.log('[preview-comms] Relay implementation changed; leaving it untouched.')
}
