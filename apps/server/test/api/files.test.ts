import { mkdir, readdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { MAX_UPLOAD_FILE_BYTES } from "@larness/shared";
import { describe, expect, it } from "vitest";
import { ProjectWriteLock } from "../../src/modules/agent/projectWriteLock.js";
import { withTempDir } from "../helpers.js";
import { startAuthorizedServer, stopAuthorizedServer } from "../support/server.js";

describe("M2-1 files API", () => {
  it("reads complete UTF-8, saves with durable idempotency and metadata-only events", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        await mkdir(root);
        const original = `\ufeff${"line\r\n".repeat(2500)}`;
        await writeFile(path.join(root, "a.txt"), original);
        const headers = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const created = await started.running.app.inject({
          method: "POST",
          url: "/api/projects",
          headers,
          payload: { rootPath: root },
        });
        const projectId = created.json().id as string;
        const get = () =>
          started.running.app.inject({
            url: `/api/files?projectId=${projectId}&path=a.txt`,
            headers,
          });
        const opened = await get();
        expect(opened.statusCode).toBe(200);
        expect(opened.json()).toMatchObject({
          content: original,
          encoding: "utf-8",
          size: Buffer.byteLength(original),
        });
        const payload = {
          scope: { projectId },
          path: "a.txt",
          content: "editor-body-test-marker\r\n",
          expectedVersion: opened.json().version,
        };
        const save = (body = payload, key = "save-1") =>
          started.running.app.inject({
            method: "PUT",
            url: "/api/files",
            headers: { ...headers, "idempotency-key": key },
            payload: body,
          });
        const saved = await save();
        expect(saved.statusCode).toBe(200);
        expect(await readFile(path.join(root, "a.txt"), "utf8")).toBe(payload.content);
        expect((await save()).json()).toEqual(saved.json());
        expect((await save({ ...payload, content: "different" })).statusCode).toBe(409);
        expect((await save(payload, "stale-version")).json()).toMatchObject({
          error: { code: "VERSION_CONFLICT", details: { currentVersion: saved.json().version } },
        });
        const events = started.running.sqlite
          .prepare("SELECT seq, payload_json FROM resource_events")
          .all() as { seq: number; payload_json: string }[];
        expect(events).toHaveLength(1);
        expect(events[0]?.seq).toBe(1);
        expect(JSON.stringify(events)).not.toContain("editor-body-test-marker");
        const operation = started.running.sqlite
          .prepare("SELECT status, result_json FROM resource_operations")
          .get();
        expect(operation).toMatchObject({ status: "COMPLETED" });
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("enforces auth, relative paths, file types, size limits and standalone scope", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        await mkdir(root);
        await writeFile(path.join(root, "a.txt"), "unchanged");
        await writeFile(path.join(root, "binary"), Buffer.from([0, 1]));
        await writeFile(path.join(root, "invalid"), Buffer.from([0xff]));
        await writeFile(path.join(root, "large"), "a".repeat(512 * 1024 + 1));
        await symlink(
          path.join(dir, "data"),
          path.join(root, "outside"),
          process.platform === "win32" ? "junction" : undefined,
        );
        const headers = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const projectId = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/projects",
            headers,
            payload: { rootPath: root },
          })
        ).json().id as string;
        const get = (file: string, extra = "") =>
          started.running.app.inject({
            url: `/api/files?projectId=${projectId}&path=${encodeURIComponent(file)}${extra}`,
            headers,
          });
        expect(
          (
            await started.running.app.inject({
              url: `/api/files?projectId=${projectId}&path=a.txt`,
            })
          ).statusCode,
        ).toBe(401);
        for (const file of ["../data/config.json", root, "C:\\Windows\\file", "a.txt:stream"])
          expect((await get(file)).statusCode).toBeGreaterThanOrEqual(400);
        expect((await get("outside/config.json")).statusCode).toBe(403);
        for (const file of ["binary", "invalid"])
          expect((await get(file)).json()).toMatchObject({ error: { code: "FILE_NOT_EDITABLE" } });
        expect((await get("large")).statusCode).toBe(413);
        expect((await get("a.txt", "&sessionId=fake")).statusCode).toBe(400);
        const read = (await get("a.txt")).json();
        expect(
          (
            await started.running.app.inject({
              method: "PUT",
              url: "/api/files",
              headers: { cookie: started.cookie, origin: started.origin },
              payload: {
                scope: { projectId },
                path: "a.txt",
                content: "bad",
                expectedVersion: read.version,
              },
            })
          ).statusCode,
        ).toBe(403);
        const session = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/sessions",
            headers,
            payload: {},
          })
        ).json();
        await writeFile(path.join(session.workspacePath, "own.txt"), "standalone");
        const own = await started.running.app.inject({
          url: `/api/files?sessionId=${session.id}&path=own.txt`,
          headers,
        });
        expect(own.statusCode).toBe(200);
        expect(own.json().content).toBe("standalone");
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("lists directories lazily with stable pagination and ignore rules", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        for (const entry of ["src", ".git", "node_modules", ".larness"])
          await mkdir(path.join(root, entry), { recursive: true });
        await writeFile(path.join(root, "a.txt"), "a");
        await writeFile(path.join(root, "b.txt"), "b");
        await writeFile(path.join(root, "src", "nested"), "nested");
        const headers = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const id = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/projects",
            headers,
            payload: { rootPath: root },
          })
        ).json().id;
        const first = await started.running.app.inject({
          url: `/api/projects/${id}/files?limit=1`,
          headers,
        });
        expect(first.statusCode).toBe(200);
        expect(first.json().items).toEqual([
          {
            name: "src",
            path: "src",
            type: "directory",
            entryVersion: expect.stringMatching(/^[a-f0-9]{64}$/),
          },
        ]);
        const next = await started.running.app.inject({
          url: `/api/projects/${id}/files?limit=1&cursor=${encodeURIComponent(first.json().nextCursor)}`,
          headers,
        });
        expect(next.json().items[0].name).toBe("a.txt");
        await writeFile(path.join(root, "new.txt"), "new");
        expect(
          (
            await started.running.app.inject({
              url: `/api/projects/${id}/files?limit=1&cursor=${encodeURIComponent(first.json().nextCursor)}`,
              headers,
            })
          ).statusCode,
        ).toBe(409);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("returns default-ignored entries only when the tree asks for them", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        for (const entry of [".git", "node_modules", "dist", "generated"])
          await mkdir(path.join(root, entry), { recursive: true });
        await writeFile(path.join(root, "keep.txt"), "keep");
        const headers = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const id = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/projects",
            headers,
            payload: { rootPath: root },
          })
        ).json().id as string;
        expect(
          (
            await started.running.app.inject({
              method: "PATCH",
              url: `/api/projects/${id}`,
              headers,
              payload: { settings: { ignore: ["generated"] } },
            })
          ).statusCode,
        ).toBe(200);
        const names = async (query = "") => {
          const response = await started.running.app.inject({
            url: `/api/projects/${id}/files?limit=50${query}`,
            headers,
          });
          expect(response.statusCode).toBe(200);
          return (response.json().items as { name: string }[]).map((item) => item.name).sort();
        };
        expect(await names()).toEqual(["keep.txt"]);
        expect(await names("&showIgnored=true")).toEqual([
          ".git",
          "dist",
          "generated",
          "keep.txt",
          "node_modules",
        ]);
        expect(await names("&showIgnored=false")).toEqual(["keep.txt"]);
        expect(
          (
            await started.running.app.inject({
              url: `/api/projects/${id}/files?showIgnored=yes`,
              headers,
            })
          ).statusCode,
        ).toBe(400);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("keeps the protected runtime directory hidden when showIgnored is set", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        // The project root contains the Larness data directory: `data` must stay
        // invisible even when the tree asks for default-ignored entries.
        const root = await realpath(dir);
        await mkdir(path.join(root, ".git"));
        const headers = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const id = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/projects",
            headers,
            payload: { rootPath: root },
          })
        ).json().id as string;
        const response = await started.running.app.inject({
          url: `/api/projects/${id}/files?limit=50&showIgnored=true`,
          headers,
        });
        expect(response.statusCode).toBe(200);
        expect((response.json().items as { name: string }[]).map((item) => item.name)).toEqual([
          ".git",
        ]);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("serializes overlapping Agent/file writers and prevents project removal during writes", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        const nested = path.join(root, "nested");
        await mkdir(nested, { recursive: true });
        await writeFile(path.join(nested, "a.txt"), "unchanged");
        const headers = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const create = async (rootPath: string) =>
          (
            await started.running.app.inject({
              method: "POST",
              url: "/api/projects",
              headers,
              payload: { rootPath },
            })
          ).json();
        const parent = await create(root),
          child = await create(nested);
        const lock = new ProjectWriteLock({
          db: started.running.db,
          projectId: parent.id,
          owner: "poc",
          executionId: "active-writer",
        });
        expect(lock.acquire()).not.toBeNull();
        try {
          const read = (
            await started.running.app.inject({
              url: `/api/files?projectId=${child.id}&path=a.txt`,
              headers,
            })
          ).json();
          const saved = await started.running.app.inject({
            method: "PUT",
            url: "/api/files",
            headers,
            payload: {
              scope: { projectId: child.id },
              path: "a.txt",
              expectedVersion: read.version,
              content: "must not write",
            },
          });
          expect(saved.json()).toMatchObject({ error: { code: "RESOURCE_LOCKED" } });
          expect(
            (
              await started.running.app.inject({
                method: "DELETE",
                url: `/api/projects/${parent.id}`,
                headers,
              })
            ).statusCode,
          ).toBe(409);
          expect(await readFile(path.join(nested, "a.txt"), "utf8")).toBe("unchanged");
        } finally {
          lock.release();
        }
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });
});

it("quick-opens matching files from the authorized root and excludes ignored paths and links", async () => {
  await withTempDir(async (dir) => {
    const root = path.join(dir, "project");
    const data = path.join(root, "runtime");
    await mkdir(root);
    const started = await startAuthorizedServer(data);
    try {
      for (const folder of ["src/deep", "test", "node_modules", "hidden"]) {
        await mkdir(path.join(root, folder), { recursive: true });
        await writeFile(path.join(root, folder, "note.ts"), "");
      }
      await writeFile(path.join(data, "note.ts"), "");
      await symlink(
        path.join(root, "src"),
        path.join(root, "linked"),
        process.platform === "win32" ? "junction" : undefined,
      );
      const headers = {
        cookie: started.cookie,
        origin: started.origin,
        "x-csrf-token": started.csrf,
      };
      const created = await started.running.app.inject({
        method: "POST",
        url: "/api/projects",
        headers,
        payload: { rootPath: root },
      });
      expect(created.statusCode).toBe(201);
      const { id } = created.json();
      const updated = await started.running.app.inject({
        method: "PATCH",
        url: `/api/projects/${id}`,
        headers,
        payload: { settings: { ignore: ["hidden"] } },
      });
      expect(updated.statusCode).toBe(200);
      const prefix = `/api/projects/${id}/files/search`;
      expect((await started.running.app.inject({ url: `${prefix}?q=note` })).statusCode).toBe(401);
      const search = (q: string) =>
        started.running.app.inject({
          url: `${prefix}?q=${encodeURIComponent(q)}`,
          headers,
        });
      expect((await search("note")).json()).toEqual({
        items: [
          { path: "src/deep/note.ts", name: "note.ts" },
          { path: "test/note.ts", name: "note.ts" },
        ],
        partial: false,
      });
      expect((await search("src/nt")).json()).toEqual({
        items: [{ path: "src/deep/note.ts", name: "note.ts" }],
        partial: false,
      });
      expect((await search(" ")).statusCode).toBe(400);
      for (let index = 0; index <= 60; index++)
        await writeFile(path.join(root, `match-${index}.txt`), "");
      const limited = (await search("match")).json();
      expect(limited.items).toHaveLength(60);
      expect(limited.partial).toBe(true);
    } finally {
      await stopAuthorizedServer(started);
    }
  });
});

it("creates and moves real files without overwriting or accepting stale versions", async () => {
  await withTempDir(async (dir) => {
    const started = await startAuthorizedServer(path.join(dir, "data"));
    try {
      const root = path.join(dir, "project");
      await mkdir(root);
      await writeFile(path.join(root, "source.txt"), "seed");
      const headers = {
        cookie: started.cookie,
        origin: started.origin,
        "x-csrf-token": started.csrf,
      };
      const created = await started.running.app.inject({
        method: "POST",
        url: "/api/projects",
        headers,
        payload: { rootPath: root },
      });
      expect(created.statusCode).toBe(201);
      const projectId = created.json().id;
      const act = (key: string, action: Record<string, unknown>) =>
        started.running.app.inject({
          method: "POST",
          url: "/api/files/actions",
          headers: { ...headers, "idempotency-key": key },
          payload: { scope: { projectId }, ...action },
        });
      expect((await act("dir", { action: "createDirectory", path: "sub" })).statusCode).toBe(200);
      expect((await act("empty", { action: "createFile", path: "sub/empty.txt" })).statusCode).toBe(
        200,
      );
      expect(await readFile(path.join(root, "sub/empty.txt"), "utf8")).toBe("");
      const source = await started.running.app.inject({
        url: `/api/files?projectId=${projectId}&path=source.txt`,
        headers,
      });
      const move = {
        action: "move",
        path: "source.txt",
        destination: "sub/renamed.txt",
        expectedVersion: source.json().version,
      };
      expect((await act("existing", { ...move, destination: "sub/empty.txt" })).statusCode).toBe(
        409,
      );
      expect(
        (await act("stale", { ...move, expectedVersion: "a".repeat(64) })).json().error.code,
      ).toBe("VERSION_CONFLICT");
      const moved = await act("move", move);
      expect(moved.statusCode).toBe(200);
      expect((await act("move", move)).json()).toEqual(moved.json());
      expect(await readFile(path.join(root, "sub/renamed.txt"), "utf8")).toBe("seed");
      await expect(readFile(path.join(root, "source.txt"))).rejects.toMatchObject({
        code: "ENOENT",
      });
      expect((await act("outside", { action: "createFile", path: "../outside" })).statusCode).toBe(
        400,
      );
    } finally {
      await stopAuthorizedServer(started);
    }
  });
});

it("reconciles a move whose disk change completed before the result transaction failed", async () => {
  await withTempDir(async (dir) => {
    const started = await startAuthorizedServer(path.join(dir, "data"));
    try {
      const root = path.join(dir, "project");
      await mkdir(root);
      await writeFile(path.join(root, "before.txt"), "original");
      const headers = {
        cookie: started.cookie,
        origin: started.origin,
        "x-csrf-token": started.csrf,
      };
      const project = await started.running.app.inject({
        method: "POST",
        url: "/api/projects",
        headers,
        payload: { rootPath: root },
      });
      expect(project.statusCode).toBe(201);
      const projectId = project.json().id;
      const opened = await started.running.app.inject({
        url: `/api/files?projectId=${projectId}&path=before.txt`,
        headers,
      });
      started.running.sqlite.exec(`
        CREATE TRIGGER fail_file_action_commit BEFORE UPDATE ON resource_operations
        WHEN NEW.kind = 'file.action' AND NEW.status = 'COMPLETED'
        BEGIN SELECT RAISE(ABORT, 'fixture failure'); END
      `);
      const request = () =>
        started.running.app.inject({
          method: "POST",
          url: "/api/files/actions",
          headers: { ...headers, "idempotency-key": "move-recover" },
          payload: {
            scope: { projectId },
            action: "move",
            path: "before.txt",
            destination: "after.txt",
            expectedVersion: opened.json().version,
          },
        });
      expect((await request()).statusCode).toBeGreaterThanOrEqual(400);
      expect(await readFile(path.join(root, "after.txt"), "utf8")).toBe("original");
      await expect(readFile(path.join(root, "before.txt"), "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });
      const options = { db: started.running.db, dataDir: started.running.dataDir };
      const writer = new ProjectWriteLock({
        db: options.db,
        projectId,
        owner: "fixture",
        executionId: "fixture",
      });
      expect(writer.acquire()).toBeNull();
      started.running.sqlite.exec("DROP TRIGGER fail_file_action_commit");
      const { reconcileFileActions } = await import("../../src/modules/files/actions.js");
      await reconcileFileActions(options);
      expect((await request()).json()).toMatchObject({
        previousPath: "before.txt",
        path: "after.txt",
      });
      expect(writer.acquire()).not.toBeNull();
      writer.release();
    } finally {
      await stopAuthorizedServer(started);
    }
  });
});

it("deletes only the confirmed file version, including binary files, and replays the result", async () => {
  await withTempDir(async (dir) => {
    const started = await startAuthorizedServer(path.join(dir, "data"));
    try {
      const root = path.join(dir, "project");
      await mkdir(root);
      const file = path.join(root, "image.bin");
      await writeFile(file, Buffer.from([0, 1]));
      const headers = {
        cookie: started.cookie,
        origin: started.origin,
        "x-csrf-token": started.csrf,
      };
      const project = await started.running.app.inject({
        method: "POST",
        url: "/api/projects",
        headers,
        payload: { rootPath: root },
      });
      expect(project.statusCode).toBe(201);
      const projectId = project.json().id;
      const version = async () => {
        const result = await started.running.app.inject({
          url: `/api/projects/${projectId}/files`,
          headers,
        });
        const entry = result
          .json()
          .items.find((item: { name: string }) => item.name === "image.bin");
        expect(entry.entryVersion).toMatch(/^[a-f0-9]{64}$/);
        return entry.entryVersion;
      };
      const remove = (
        key: string,
        expectedVersion: string,
        confirmed: boolean,
        path = "image.bin",
      ) =>
        started.running.app.inject({
          method: "POST",
          url: "/api/files/actions",
          headers: { ...headers, "idempotency-key": key },
          payload: { scope: { projectId }, action: "deleteFile", confirmed, expectedVersion, path },
        });
      await mkdir(path.join(root, "sub"));
      await symlink(
        path.join(root, "sub"),
        path.join(root, "alias"),
        process.platform === "win32" ? "junction" : undefined,
      );
      const before = await version();
      expect((await remove("unconfirmed", before, false)).statusCode).toBe(400);
      expect((await remove("root", before, true, ".")).statusCode).toBe(400);
      expect((await remove("directory", before, true, "sub")).statusCode).toBe(400);
      expect((await remove("link", before, true, "alias")).statusCode).toBe(403);
      await writeFile(file, Buffer.from([0, 1, 2]));
      expect((await remove("stale", before, true)).json().error.code).toBe("VERSION_CONFLICT");
      expect(await readFile(file)).toEqual(Buffer.from([0, 1, 2]));
      const current = await version();
      const removed = await remove("delete", current, true);
      expect(removed.statusCode).toBe(200);
      await expect(readFile(file)).rejects.toMatchObject({ code: "ENOENT" });
      await writeFile(file, "replacement");
      expect((await remove("delete", current, true)).json()).toEqual(removed.json());
      expect(await readFile(file, "utf8")).toBe("replacement");
      expect(
        started.running.sqlite.prepare("SELECT payload_json FROM resource_events").all(),
      ).toContainEqual({
        payload_json: JSON.stringify({ path: "image.bin", changeType: "deleted" }),
      });
    } finally {
      await stopAuthorizedServer(started);
    }
  });
});

it("recursively deletes the confirmed directory and leaves symlink destinations intact", async () => {
  await withTempDir(async (dir) => {
    const root = path.join(dir, "project");
    const parent = path.join(root, "protected");
    const data = path.join(parent, "runtime");
    await mkdir(parent, { recursive: true });
    const started = await startAuthorizedServer(data);
    try {
      await mkdir(path.join(root, "remove", "nested"), { recursive: true });
      await writeFile(path.join(root, "remove", "nested", ".hidden"), "delete");
      const outside = path.join(dir, "outside");
      await mkdir(outside);
      await writeFile(path.join(outside, "keep"), "keep");
      await symlink(
        outside,
        path.join(root, "remove", "link"),
        process.platform === "win32" ? "junction" : undefined,
      );
      const headers = {
        cookie: started.cookie,
        origin: started.origin,
        "x-csrf-token": started.csrf,
      };
      const project = await started.running.app.inject({
        method: "POST",
        url: "/api/projects",
        headers,
        payload: { rootPath: root },
      });
      expect(project.statusCode).toBe(201);
      const projectId = project.json().id;
      const listing = await started.running.app.inject({
        url: `/api/projects/${projectId}/files`,
        headers,
      });
      const entries = listing.json().items as { path: string; entryVersion: string }[];
      const deleteDirectory = (
        key: string,
        path: string,
        expectedVersion: string,
        confirmed = true,
      ) =>
        started.running.app.inject({
          method: "POST",
          url: "/api/files/actions",
          headers: { ...headers, "idempotency-key": key },
          payload: {
            scope: { projectId },
            action: "deleteDirectory",
            confirmed,
            expectedVersion,
            path,
          },
        });
      const moveDirectory = (key: string, destination: string) =>
        started.running.app.inject({
          method: "POST",
          url: "/api/files/actions",
          headers: { ...headers, "idempotency-key": key },
          payload: {
            scope: { projectId },
            action: "moveDirectory",
            path: "remove",
            destination,
            expectedVersion: entries.find((entry) => entry.path === "remove")?.entryVersion,
          },
        });
      expect((await moveDirectory("into-self", "remove/nested/moved")).statusCode).toBe(400);
      expect((await moveDirectory("occupied", "protected")).statusCode).toBe(409);
      expect((await moveDirectory("move-directory", "renamed")).statusCode).toBe(200);
      expect(await readFile(path.join(root, "renamed", "nested", ".hidden"), "utf8")).toBe(
        "delete",
      );
      expect((await moveDirectory("move-directory", "renamed")).statusCode).toBe(200);
      const renamed = (
        await started.running.app.inject({ url: `/api/projects/${projectId}/files`, headers })
      )
        .json()
        .items.find((entry: { path: string }) => entry.path === "renamed");
      expect(
        (await deleteDirectory("delete-renamed", "renamed", renamed.entryVersion)).statusCode,
      ).toBe(200);
      expect(await readFile(path.join(outside, "keep"), "utf8")).toBe("keep");
      await mkdir(path.join(root, "remove", "nested"), { recursive: true });
      await writeFile(path.join(root, "remove", "nested", ".hidden"), "delete");
      const updatedList = await started.running.app.inject({
        url: `/api/projects/${projectId}/files`,
        headers,
      });
      const version =
        updatedList.json().items.find((entry: { path: string }) => entry.path === "remove")
          ?.entryVersion ?? "";
      expect(version).toMatch(/^[a-f0-9]{64}$/);
      expect((await deleteDirectory("root", ".", version)).statusCode).toBe(400);
      expect(
        (
          await deleteDirectory(
            "unsafe",
            "protected",
            entries.find((entry) => entry.path === "protected")?.entryVersion ?? "",
          )
        ).statusCode,
      ).toBe(403);
      expect((await deleteDirectory("cancel", "remove", version, false)).statusCode).toBe(400);
      expect((await deleteDirectory("stale", "remove", "a".repeat(64))).json().error.code).toBe(
        "VERSION_CONFLICT",
      );
      const removed = await deleteDirectory("remove", "remove", version);
      expect(removed.statusCode).toBe(200);
      await expect(readFile(path.join(root, "remove", "nested", ".hidden"))).rejects.toMatchObject({
        code: "ENOENT",
      });
      expect(await readFile(path.join(outside, "keep"), "utf8")).toBe("keep");
      expect((await deleteDirectory("remove", "remove", version)).json()).toEqual(removed.json());
    } finally {
      await stopAuthorizedServer(started);
    }
  });
});

describe("129 raw file transfers", () => {
  const headers = (started: Awaited<ReturnType<typeof startAuthorizedServer>>) => ({
    cookie: started.cookie,
    origin: started.origin,
    "x-csrf-token": started.csrf,
  });

  it("downloads original bytes with attachment headers and refuses non-files", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        await mkdir(root);
        await mkdir(path.join(root, "folder"));
        await mkdir(path.join(dir, "outside"));
        const bytes = Buffer.from([0, 1, 2, 3, 255, 254, 10, 13]);
        await writeFile(path.join(root, "logo.png"), bytes);
        await writeFile(path.join(root, "图标.png"), bytes);
        await writeFile(path.join(dir, "outside", "leak.bin"), bytes);
        await symlink(path.join(dir, "outside", "leak.bin"), path.join(root, "link.bin"));
        const auth = headers(started);
        const projectId = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/projects",
            headers: auth,
            payload: { rootPath: root },
          })
        ).json().id as string;
        const download = (file: string, extra: Record<string, string> = {}) =>
          started.running.app.inject({
            url: `/api/files/raw?projectId=${projectId}&path=${encodeURIComponent(file)}`,
            headers: { ...auth, ...extra },
          });
        const downloaded = await download("logo.png");
        expect(downloaded.statusCode).toBe(200);
        expect(downloaded.rawPayload.equals(bytes)).toBe(true);
        expect(downloaded.headers["content-type"]).toBe("application/octet-stream");
        expect(downloaded.headers["content-disposition"]).toBe(
          "attachment; filename*=UTF-8''logo.png",
        );
        expect(downloaded.headers["x-content-type-options"]).toBe("nosniff");
        expect(downloaded.headers["cache-control"]).toBe("no-store");
        expect(downloaded.headers["content-length"]).toBe(String(bytes.length));
        expect(downloaded.headers["x-larness-file-version"]).toMatch(/^[a-f0-9]{64}$/);
        const renamed = await download("图标.png");
        expect(renamed.statusCode).toBe(200);
        expect(renamed.headers["content-disposition"]).toBe(
          `attachment; filename*=UTF-8''${encodeURIComponent("图标.png")}`,
        );
        expect((await download("folder")).json().error.code).toBe("VALIDATION_ERROR");
        expect((await download("missing.bin")).json().error.code).toBe("NOT_FOUND");
        expect((await download("link.bin")).json().error.code).toBe("PATH_OUTSIDE_PROJECT");
        expect((await download("../outside/leak.bin")).statusCode).toBe(400);
        const anonymous = await started.running.app.inject({
          url: `/api/files/raw?projectId=${projectId}&path=logo.png`,
        });
        expect(anonymous.statusCode).toBe(401);
        // Reads are protected by session cookies + SameSite, not by Origin.
        expect((await download("logo.png", { origin: "http://evil.example" })).statusCode).toBe(
          200,
        );
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("uploads raw bytes without overwriting unless If-Match matches", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        await mkdir(root);
        await mkdir(path.join(root, "assets"));
        await mkdir(path.join(root, "docs"));
        const auth = headers(started);
        const projectId = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/projects",
            headers: auth,
            payload: { rootPath: root },
          })
        ).json().id as string;
        const upload = (input: {
          path: string;
          bytes: Buffer;
          key?: string;
          match?: string;
          headers?: Record<string, string>;
        }) =>
          started.running.app.inject({
            method: "PUT",
            url: `/api/files/raw?projectId=${projectId}&path=${encodeURIComponent(input.path)}`,
            headers: {
              ...auth,
              "content-type": "application/octet-stream",
              "idempotency-key": input.key ?? crypto.randomUUID(),
              ...(input.match === undefined ? {} : { "if-match": input.match }),
              ...input.headers,
            },
            payload: input.bytes,
          });
        const first = Buffer.from([0, 9, 8, 7, 255]);
        const created = await upload({ path: "assets/logo.bin", bytes: first, key: "upload-1" });
        expect(created.statusCode).toBe(200);
        expect(created.json()).toMatchObject({ path: "assets/logo.bin", size: 5, created: true });
        expect(await readFile(path.join(root, "assets", "logo.bin"))).toEqual(first);
        expect(
          (await upload({ path: "assets/logo.bin", bytes: first, key: "upload-1" })).json(),
        ).toEqual(created.json());
        expect(
          (
            await upload({ path: "assets/logo.bin", bytes: Buffer.from("other"), key: "upload-1" })
          ).json().error.code,
        ).toBe("CONFLICT");
        const existing = await upload({ path: "assets/logo.bin", bytes: Buffer.from("next") });
        expect(existing.statusCode).toBe(409);
        expect(existing.json().error).toMatchObject({
          code: "CONFLICT",
          details: { currentVersion: created.json().version, size: 5 },
        });
        expect(await readFile(path.join(root, "assets", "logo.bin"))).toEqual(first);
        const stale = await upload({
          path: "assets/logo.bin",
          bytes: Buffer.from("next"),
          match: "a".repeat(64),
        });
        expect(stale.json().error.code).toBe("VERSION_CONFLICT");
        expect(await readFile(path.join(root, "assets", "logo.bin"))).toEqual(first);
        const replaced = await upload({
          path: "assets/logo.bin",
          bytes: Buffer.from("next"),
          match: created.json().version,
        });
        expect(replaced.statusCode).toBe(200);
        expect(replaced.json()).toMatchObject({
          created: false,
          previousVersion: created.json().version,
        });
        expect(await readFile(path.join(root, "assets", "logo.bin"), "utf8")).toBe("next");
        const empty = await upload({ path: "docs/empty.txt", bytes: Buffer.alloc(0) });
        expect(empty.statusCode).toBe(200);
        expect(await readFile(path.join(root, "docs", "empty.txt"))).toEqual(Buffer.alloc(0));
        expect((await upload({ path: "missing/a.txt", bytes: first })).json().error.code).toBe(
          "NOT_FOUND",
        );
        expect((await upload({ path: ".", bytes: first })).json().error.code).toBe(
          "VALIDATION_ERROR",
        );
        expect((await upload({ path: "docs", bytes: first })).json().error.code).toBe("CONFLICT");
        expect((await upload({ path: "docs/bad:name.txt", bytes: first })).statusCode).toBe(400);
        expect(
          (
            await upload({
              path: "docs/no-key.txt",
              bytes: first,
              headers: { "idempotency-key": "" },
            })
          ).statusCode,
        ).toBe(400);
        expect(
          (
            await upload({
              path: "docs/no-csrf.txt",
              bytes: first,
              headers: { "x-csrf-token": "" },
            })
          ).json().error.code,
        ).toBe("CSRF_INVALID");
        expect(
          (
            await started.running.app.inject({
              method: "PUT",
              url: `/api/files/raw?projectId=${projectId}&path=docs/anonymous.txt`,
              headers: {
                "content-type": "application/octet-stream",
                "idempotency-key": "x",
                origin: started.origin,
              },
              payload: first,
            })
          ).json().error.code,
        ).toBe("UNAUTHENTICATED");
        expect(
          (
            await started.running.app.inject({
              method: "PUT",
              url: `/api/files/raw?projectId=${projectId}&path=docs/cross-origin.txt`,
              headers: {
                ...auth,
                "content-type": "application/octet-stream",
                "idempotency-key": "cross-origin",
                origin: "http://evil.example",
              },
              payload: first,
            })
          ).json().error.code,
        ).toBe("ORIGIN_INVALID");
        const events = started.running.sqlite
          .prepare("SELECT payload_json FROM resource_events ORDER BY seq")
          .all() as { payload_json: string }[];
        expect(events.map((event) => JSON.parse(event.payload_json).changeType)).toEqual([
          "created",
          "modified",
          "created",
        ]);
        expect(Object.keys(JSON.parse(events[0]?.payload_json ?? "{}")).sort()).toEqual([
          "changeType",
          "path",
          "version",
        ]);
        const audits = started.running.sqlite
          .prepare("SELECT action FROM audit_logs WHERE action = 'file.uploaded'")
          .all() as { action: string }[];
        expect(audits).toHaveLength(3);
        const operations = started.running.sqlite
          .prepare("SELECT kind, status FROM resource_operations")
          .all() as { kind: string; status: string }[];
        expect(new Set(operations.map((row) => row.kind))).toEqual(new Set(["file.upload"]));
        expect(operations.filter((row) => row.status === "COMPLETED")).toHaveLength(3);
        expect((await readdir(path.join(root, "assets"))).sort()).toEqual(["logo.bin"]);
        expect((await readdir(path.join(root, "docs"))).sort()).toEqual(["empty.txt"]);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("rejects uploads above the transfer limit without touching the target", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(path.join(dir, "data"));
      try {
        const root = path.join(dir, "project");
        await mkdir(root);
        const auth = headers(started);
        const projectId = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/projects",
            headers: auth,
            payload: { rootPath: root },
          })
        ).json().id as string;
        const oversized = await started.running.app.inject({
          method: "PUT",
          url: `/api/files/raw?projectId=${projectId}&path=big.bin`,
          headers: {
            ...auth,
            "content-type": "application/octet-stream",
            "idempotency-key": "too-big",
          },
          payload: Buffer.alloc(MAX_UPLOAD_FILE_BYTES + 1),
        });
        expect(oversized.statusCode).toBe(413);
        expect(oversized.json().error.code).toBe("PAYLOAD_TOO_LARGE");
        expect(await readdir(root)).toEqual([]);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });
});
