import { describe, expect, it } from "vitest";
import { readPracticeReply } from "../practice";

const current = { requestId: 7, generation: 2 };

describe("practice worker reply protocol", () => {
  it.each([null, "e5", { generation: 2 }, { requestId: 7 }, { ...current, san: ["e5"] },
    { ...current, requestId: 7.5 }, { ...current, generation: -1 }])(
    "rejects malformed data: %j",
    data => expect(readPracticeReply(data, current)).toEqual({ kind: "malformed" }),
  );

  it.each([{ requestId: 6, generation: 2 }, { requestId: 7, generation: 1 }])(
    "rejects a stale request or context: %j",
    data => expect(readPracticeReply({ ...data, san: "e5" }, current)).toEqual({ kind: "stale" }),
  );

  it.each(["e5", null])("recognises a current reply: %j", san => {
    expect(readPracticeReply({ ...current, san }, current)).toEqual({ kind: "current", san });
  });
});
