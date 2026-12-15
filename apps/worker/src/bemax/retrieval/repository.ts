import type { MemoryNode } from "../memory-graph/types.js";

export interface MemoryRepository {
  evidence?(owner:string, project:string|null, now:number):Promise<import("../evidence/qualification.js").Finding[]>;
  search(query: string, ownerId: string, limit?: number): Promise<MemoryNode[]>;
  getById(id: string, ownerId: string): Promise<MemoryNode | null>;
  save(memory: MemoryNode): Promise<void>;
}
