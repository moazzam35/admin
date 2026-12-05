// Project ordering helpers.
//
// Every list mutation (insert at position, move, delete, manual reorder) rewrites
// sortOrder to a contiguous 0..n-1 range inside one serializable transaction, so
// the public portfolio always sees a deterministic order and no duplicate
// positions can persist. Serializable isolation + retry covers concurrent admin
// writes (Prisma raises P2034 on a serialization failure).

import { DB_UNREACHABLE_HINT, isDbUnreachableError } from "./helpers";

const TX_OPTIONS = {
  isolationLevel: "Serializable",
  maxWait: 10000,
  timeout: 20000,
};

const ORDER_BY = [{ sortOrder: "asc" }, { id: "asc" }];

export class ProjectApiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ProjectApiError";
    this.code = code;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function inSerializableTransaction(prisma, fn, attempts = 4) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await prisma.$transaction(fn, TX_OPTIONS);
    } catch (err) {
      const retryable =
        err?.code === "P2034" ||
        /could not serialize|deadlock detected/i.test(err?.message || "");
      if (!retryable || attempt === attempts - 1) throw err;
      await sleep(60 * (attempt + 1));
    }
  }
}

async function loadProjectRows(tx) {
  return tx.project.findMany({
    orderBy: ORDER_BY,
    select: { id: true, title: true, sortOrder: true },
  });
}

/**
 * Rewrite sortOrder to 0..ids.length-1 and keep the stored display number in
 * lockstep with the position (the public card number and the admin list number
 * are position-based, so `num` must never point at an old slot).
 */
export async function writeOrder(tx, ids) {
  for (let index = 0; index < ids.length; index += 1) {
    const position = index + 1;
    await tx.project.update({
      where: { id: ids[index] },
      data: {
        sortOrder: index,
        num: String(position).padStart(2, "0"),
      },
    });
  }
}

function assertUniqueTitle(title, rows, excludeId) {
  const key = String(title || "").trim().toLowerCase();
  const duplicate = rows.find(
    (row) => row.id !== excludeId && row.title.trim().toLowerCase() === key
  );
  if (duplicate) {
    throw new ProjectApiError(
      "DUPLICATE_TITLE",
      `A project titled "${duplicate.title}" already exists. Edit that project instead of adding a duplicate.`
    );
  }
}

function describePosition(count) {
  return count === 0 ? "Position must be 1." : `Position must be between 1 and ${count}.`;
}

/**
 * Create a project, inserting it at a 1-based position and shifting later
 * projects down. Omitted position appends.
 */
export async function createProject(prisma, { data, position, published }) {
  return inSerializableTransaction(prisma, async (tx) => {
    const rows = await loadProjectRows(tx);
    assertUniqueTitle(data.title, rows);

    const count = rows.length;
    const target = position === undefined ? count : position - 1;
    if (target < 0 || target > count) {
      throw new ProjectApiError(
        "INVALID_POSITION",
        `Position must be between 1 and ${count + 1}.`
      );
    }

    // Create first, then rewrite the whole list (including the new row) to
    // contiguous positions — this heals gaps and keeps `num` in sync.
    const created = await tx.project.create({
      data: {
        ...data,
        sortOrder: target,
        ...(published === undefined ? {} : { published }),
      },
    });

    const orderedIds = rows.map((row) => row.id);
    orderedIds.splice(target, 0, created.id);
    await writeOrder(tx, orderedIds);

    return tx.project.findUnique({ where: { id: created.id } });
  });
}

/**
 * Update a project and, when a position is supplied, move it there with the
 * same shift semantics as create. Fields not present in `data` keep their
 * stored values (the payload validator always sends the editable set).
 */
export async function updateProject(prisma, id, { data, position, published }) {
  return inSerializableTransaction(prisma, async (tx) => {
    const rows = await loadProjectRows(tx);
    const currentIndex = rows.findIndex((row) => row.id === id);
    if (currentIndex === -1) {
      throw new ProjectApiError("NOT_FOUND", "Project not found.");
    }

    assertUniqueTitle(data.title, rows, id);

    const target = position === undefined ? currentIndex : position - 1;
    if (target < 0 || target >= rows.length) {
      throw new ProjectApiError("INVALID_POSITION", describePosition(rows.length));
    }

    const orderedIds = rows.map((row) => row.id).filter((rowId) => rowId !== id);
    orderedIds.splice(target, 0, id);

    const updated = await tx.project.update({
      where: { id },
      data: {
        ...data,
        ...(published === undefined ? {} : { published }),
      },
    });

    await writeOrder(tx, orderedIds);
    return updated;
  });
}

/** Delete one project and close the gap so positions stay contiguous. */
export async function deleteProject(prisma, id) {
  return inSerializableTransaction(prisma, async (tx) => {
    const rows = await loadProjectRows(tx);
    if (!rows.some((row) => row.id === id)) {
      throw new ProjectApiError("NOT_FOUND", "Project not found.");
    }

    await tx.project.delete({ where: { id } });

    const remaining = rows.filter((row) => row.id !== id).map((row) => row.id);
    await writeOrder(tx, remaining);
    return { id };
  });
}

/**
 * Persist an explicit full ordering. The supplied ids must be exactly the
 * current set: no missing rows, no duplicates, no unknown ids.
 */
export async function reorderProjects(prisma, order) {
  const ids = Array.isArray(order) ? order.map((value) => Number(value)) : [];

  return inSerializableTransaction(prisma, async (tx) => {
    const rows = await loadProjectRows(tx);
    const currentIds = rows.map((row) => row.id);

    if (ids.length !== currentIds.length) {
      throw new ProjectApiError(
        "INVALID_ORDER",
        "Order must include every project exactly once."
      );
    }

    const known = new Set(currentIds);
    const seen = new Set();
    for (const id of ids) {
      if (!Number.isInteger(id) || !known.has(id)) {
        throw new ProjectApiError("INVALID_ORDER", `Unknown project id: ${id}`);
      }
      if (seen.has(id)) {
        throw new ProjectApiError(
          "INVALID_ORDER",
          "Order contains duplicate project ids."
        );
      }
      seen.add(id);
    }

    await writeOrder(tx, ids);
    return { ok: true };
  });
}

/** Map helper errors to HTTP status + body for admin routes. */
export function projectErrorResponse(err) {
  if (err instanceof ProjectApiError) {
    const status =
      err.code === "NOT_FOUND"
        ? 404
        : err.code === "DUPLICATE_TITLE"
          ? 409
          : 400;
    return { status, body: { error: err.message } };
  }

  if (isDbUnreachableError(err)) {
    return { status: 503, body: { error: DB_UNREACHABLE_HINT } };
  }

  return { status: 500, body: { error: "Project operation failed." } };
}
