// Stands in for a package the whole-main tests do not need (or that is not installed): shapes only.
import { EventEmitter } from 'node:events';
export class WebSocketServer extends EventEmitter { handleUpgrade() {} close() {} }
export class WebSocket extends EventEmitter { send() {} close() {} }
export default Object.assign(WebSocket, { generate: () => ({ private: '', cert: '' }), toDataURL: async () => 'data:image/png;base64,' });
export class McpServer { registerTool() {} tool() {} async connect() {} async close() {} }
export class StreamableHTTPServerTransport { async handleRequest() {} async close() {} }
export class StreamableHTTPClientTransport {}
export class Client { async connect() {} async close() {} async callTool() { return {}; } async listTools() { return { tools: [] }; } }
export class InMemoryTransport { static createLinkedPair() { return [{}, {}]; } }
export const ListToolsRequestSchema = {}; export const CallToolRequestSchema = {};
export const PDFDocument = {}; export const rgb = () => {}; export const PDFName = {}; export const StandardFonts = {};
export const tool = (name, description, inputSchema, handler) => ({ name, description, inputSchema, handler });
export const createSdkMcpServer = (o) => ({ type: 'sdk', name: o.name, instance: o });
export const query = () => { throw new Error('no Claude in this test'); };
export const startup = async () => { throw new Error('no Claude in this test'); };
class Updater extends EventEmitter { async checkForUpdates() { return null; } quitAndInstall() {} }
export const autoUpdater = new Updater();
