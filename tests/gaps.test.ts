import assert from "node:assert/strict";
import test from "node:test";
import { AssistantMessageComponent } from "@earendil-works/pi-coding-agent";
import { harness, lines, row } from "./helpers.ts";

// pi draws a blank line above every tool row with a Spacer child of the tool
// component. The compact row bypasses that child, so the extension has to put
// the blank line back where a message block ends.

test("the first tool row after a user message keeps a blank line above it", async () => {
	const h = harness();
	await h.startSession();
	await h.emit("agent_start");
	try {
		h.userMessage();
		const first = await h.start("a", "read", { path: "a.ts" });
		await h.finish("a");
		const second = await h.start("b", "bash", { command: "ls" });
		await h.finish("b");
		assert.deepEqual(lines(first), ["", "◆ read a.ts {ok}"]);
		assert.equal(row(second), "◆ $ ls {ok}", "later rows of the block stay tight");
	} finally {
		await h.emit("session_shutdown");
	}
});

test("rebuilt history keeps a blank line after every user message", async () => {
	const h = harness();
	await h.startSession();
	try {
		h.userMessage("first prompt");
		const first = h.restore("a", "read", { path: "a.ts" });
		h.userMessage("second prompt");
		const second = h.restore("b", "grep", { pattern: "x" });
		const third = h.restore("c", "read", { path: "c.ts" });
		assert.deepEqual(lines(first), ["", "◆ read a.ts {ok}"]);
		assert.deepEqual(lines(second), ["", '◆ grep "x" . {ok}']);
		assert.equal(row(third), "◆ read c.ts {ok}", "rows after the first stay tight");
	} finally {
		await h.emit("session_shutdown");
	}
});

test("visible assistant text does not stack a second blank line above tool rows", async () => {
	const h = harness();
	await h.startSession();
	await h.emit("agent_start");
	try {
		h.userMessage();
		new AssistantMessageComponent({
			role: "assistant",
			content: [
				{ type: "text", text: "Let me check that." },
				{ type: "toolCall", id: "a", name: "bash", arguments: { command: "ls" } },
			],
		} as unknown as ConstructorParameters<typeof AssistantMessageComponent>[0]);
		const tool = await h.start("a", "bash", { command: "ls" });
		await h.finish("a");
		assert.equal(row(tool), "◆ $ ls {ok}", "the assistant message already ends with a blank line");
	} finally {
		await h.emit("session_shutdown");
	}
});

test("a counted burst row still starts the block with a blank line", async () => {
	const h = harness();
	await h.startSession();
	await h.emit("agent_start");
	try {
		h.userMessage();
		const folded = await h.start("a", "read", { path: "a.ts" });
		await h.finish("a");
		const counted = await h.start("b", "read", { path: "b.ts" });
		await h.finish("b");
		assert.deepEqual(lines(folded), [""], "the folded row keeps the blank line at the top of the block");
		assert.equal(row(counted), "◆ 2× read b.ts {ok}");
	} finally {
		await h.emit("session_shutdown");
	}
});

test("a blank line above a tool row leaves clicks on the tool row", async () => {
	const h = harness();
	await h.startSession();
	await h.emit("agent_start");
	try {
		h.userMessage();
		const tool = await h.start("a", "bash", { command: "ls" });
		await h.finish("a");
		assert.deepEqual(lines(tool), ["", "◆ $ ls {ok}"]);
		const click = (y: number) =>
			tool.handleMouse({
				type: "click", button: "left", x: 2, y, screenX: 2, screenY: y, width: 80, height: 2,
				shift: false, alt: false, ctrl: false,
			} as Parameters<typeof tool.handleMouse>[0]);
		assert.equal(click(0), undefined, "the blank line does not toggle");
		assert.deepEqual(click(1), { handled: true });
	} finally {
		await h.emit("session_shutdown");
	}
});
