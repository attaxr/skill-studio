import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SAMPLE_SKILLS } from './samples';
import {
  SKILL_FILE_NAME,
  SKILL_ID_PATTERN,
  buildSkillTemplate,
  deriveSkillName,
  readFrontmatterValue,
  toSkillId,
  type SkillDocument,
  type SkillLibrary,
  type SkillSummary,
} from './model';

export class SkillRepositoryError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'SkillRepositoryError';
  }
}

export interface CreateSkillInput {
  name?: string;
  content?: string;
  fallbackName?: string;
}

function toSummary(id: string, content: string, updated: Date): SkillSummary {
  return {
    id,
    name: deriveSkillName(content, id),
    description: readFrontmatterValue(content, 'description') ?? '',
    updatedAt: updated.toISOString(),
  };
}

export class SkillRepository {
  private seeding: Promise<void> | null = null;

  constructor(readonly root: string) {}

  get location(): string {
    return path.relative(process.cwd(), this.root) || '.';
  }

  async list(): Promise<SkillLibrary> {
    await this.ensureSeeded();
    const entries = await readdir(this.root, { withFileTypes: true });
    const summaries = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && SKILL_ID_PATTERN.test(entry.name))
        .map((entry) => this.summarize(entry.name)),
    );
    const skills = summaries
      .filter((summary): summary is SkillSummary => summary !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { skills, root: this.location };
  }

  async get(id: string): Promise<SkillDocument> {
    const content = await this.readContent(id);
    const info = await stat(this.filePath(id));
    return {
      ...toSummary(id, content, info.mtime),
      content,
      path: path.join(this.location, id, SKILL_FILE_NAME),
    };
  }

  async create({ name, content, fallbackName }: CreateSkillInput): Promise<SkillSummary> {
    const title =
      content !== undefined
        ? deriveSkillName(content, fallbackName ?? 'Untitled skill')
        : name?.trim() || 'Untitled skill';
    const id = await this.uniqueId(toSkillId(title) || 'skill');
    const body = content ?? buildSkillTemplate(id, title);
    await this.writeSkill(id, body);
    return toSummary(id, body, new Date());
  }

  async save(id: string, content: string): Promise<SkillSummary> {
    await this.readContent(id);
    await this.writeAtomically(this.filePath(id), content);
    return toSummary(id, content, new Date());
  }

  async remove(id: string): Promise<void> {
    await this.readContent(id);
    await rm(this.dir(id), { recursive: true, force: true });
  }

  private async summarize(id: string): Promise<SkillSummary | null> {
    try {
      const file = this.filePath(id);
      const [content, info] = await Promise.all([readFile(file, 'utf8'), stat(file)]);
      return toSummary(id, content, info.mtime);
    } catch {
      return null;
    }
  }

  private async readContent(id: string): Promise<string> {
    const file = this.filePath(id);
    try {
      return await readFile(file, 'utf8');
    } catch {
      throw new SkillRepositoryError(404, 'Skill not found.');
    }
  }

  private dir(id: string): string {
    if (!SKILL_ID_PATTERN.test(id)) {
      throw new SkillRepositoryError(400, 'Skill ids may only contain lowercase letters, numbers, and hyphens.');
    }
    return path.join(this.root, id);
  }

  private filePath(id: string): string {
    return path.join(this.dir(id), SKILL_FILE_NAME);
  }

  private async uniqueId(base: string): Promise<string> {
    for (let attempt = 1; ; attempt += 1) {
      const candidate = attempt === 1 ? base : `${base.slice(0, 60)}-${attempt}`;
      const exists = await stat(this.dir(candidate)).then(
        () => true,
        () => false,
      );
      if (!exists) return candidate;
    }
  }

  private async writeSkill(id: string, content: string): Promise<void> {
    await mkdir(this.dir(id), { recursive: true });
    await this.writeAtomically(this.filePath(id), content);
  }

  private async writeAtomically(file: string, content: string): Promise<void> {
    const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporary, content, 'utf8');
    await rename(temporary, file);
  }

  private ensureSeeded(): Promise<void> {
    this.seeding ??= this.seedIfMissing();
    return this.seeding;
  }

  private async seedIfMissing(): Promise<void> {
    const exists = await stat(this.root).then(
      () => true,
      () => false,
    );
    if (exists) return;
    for (const sample of SAMPLE_SKILLS) {
      await this.writeSkill(sample.id, sample.content);
    }
  }
}

let repository: SkillRepository | undefined;

export function getSkillRepository(): SkillRepository {
  repository ??= new SkillRepository(
    process.env.SKILL_STUDIO_LIBRARY_DIR
      ? path.resolve(process.env.SKILL_STUDIO_LIBRARY_DIR)
      : path.join(process.cwd(), 'skill-library'),
  );
  return repository;
}

export function repositoryErrorResponse(error: unknown): Response {
  if (error instanceof SkillRepositoryError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error('[skill-studio] library operation failed', error);
  return Response.json({ error: 'The skill library could not be read or written.' }, { status: 500 });
}
