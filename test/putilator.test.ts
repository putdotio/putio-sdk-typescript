import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import { Effect, Layer, Schema } from "effect";
import { onTestFinished, test } from "vite-plus/test";

import { createPutioSdkEffectClient, makePutioFetchLayer, putioSdkLayer } from "../dist/index.js";

const readWorld = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      secret: Schema.String,
      token: Schema.String,
      url: Schema.String.check(Schema.isPattern(/^http:\/\/127\.0\.0\.1:\d+$/)),
    }),
  ),
);

const readLog = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      dropped: Schema.Int,
      requests: Schema.NonEmptyArray(
        Schema.Struct({
          method: Schema.String,
          operation: Schema.NullOr(Schema.String),
          path: Schema.String,
          status: Schema.NullOr(Schema.Int),
          unknown: Schema.Boolean,
          unknown_options: Schema.Array(Schema.String),
        }),
      ),
    }),
  ),
);

test("uploaded files keep their IDs across pages, moves and trash recovery", async ({
  annotate,
}) => {
  const { secret, token, url } = readWorld(
    execFileSync("putilator", ["world", "--json"], { encoding: "utf8" }),
  );

  onTestFinished(() => {
    execFileSync("putilator", ["close", "--port", new URL(url).port]);
  });

  const assertLogIsClean = async () => {
    const response = await fetch(`${url}/_putilator/log`, {
      headers: { authorization: `Bearer ${secret}` },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });

    assert.equal(response.status, 200, "putilator did not return its request log");

    const { dropped, requests } = readLog(await response.text());
    assert.deepEqual(
      {
        dropped,
        unknown: requests.filter((entry) => entry.unknown || entry.unknown_options.length > 0),
      },
      { dropped: 0, unknown: [] },
    );
  };

  const local = Layer.merge(
    putioSdkLayer({ accessToken: token, baseUrl: url, uploadBaseUrl: url }),
    makePutioFetchLayer(async (input, init) => {
      const request = new Request(input, init);
      assert.equal(new URL(request.url).origin, url);

      return fetch(request, { redirect: "error" });
    }),
  );

  const { files, trash } = createPutioSdkEffectClient();

  const journey = Effect.gen(function* () {
    const folder = yield* files.createFolder({ name: "Inbox", parent_id: 0 });

    const uploadFile = (name: string) =>
      Effect.gen(function* () {
        const file = new File([name], name, { type: "text/plain" });
        const upload = yield* files.upload({ file, fileName: name, parentId: folder.id });
        assert.equal(upload.type, "file");

        return upload.file.id;
      });

    const b = yield* uploadFile("b.txt");
    const a = yield* uploadFile("a.txt");
    const c = yield* uploadFile("c.txt");

    const first = yield* files.list(folder.id, { per_page: 2, sort_by: "NAME_DESC" });
    assert.ok(first.cursor);
    assert.equal(first.files.length, 2);
    const last = yield* files.continue(first.cursor);
    assert.equal(last.cursor, null);
    assert.deepEqual(
      [...first.files, ...last.files].map((file) => file.id),
      [c, b, a],
    );

    const moved = last.files[0];
    assert.ok(moved);
    assert.deepEqual(yield* files.move([moved.id], 0), []);
    const remaining = yield* files.list(folder.id, { sort_by: "NAME_ASC" });
    assert.deepEqual(
      remaining.files.map((file) => file.id),
      [b, c],
    );
    assert.equal((yield* files.get({ id: moved.id })).parent_id, 0);

    yield* files.delete([a, b, c]);
    assert.deepEqual((yield* files.list(folder.id)).files, []);
    assert.deepEqual(
      (yield* trash.list()).files.map((file) => file.id).toSorted((x, y) => x - y),
      [a, b, c].toSorted((x, y) => x - y),
    );
    yield* trash.restore({ file_ids: [c] });
    yield* trash.delete({ file_ids: [b] });
    assert.deepEqual(
      (yield* files.list(folder.id)).files.map((file) => file.id),
      [c],
    );
    assert.deepEqual(
      (yield* trash.list()).files.map((file) => file.id),
      [a],
    );
  });

  try {
    await Effect.runPromise(Effect.provide(journey, local));
  } catch (error) {
    await assertLogIsClean().catch((problem: unknown) => annotate(String(problem)));
    throw error;
  }

  await assertLogIsClean();
});
