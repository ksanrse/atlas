import { expect, test } from "nsh/test";
import { interfaceSize, navLine, navSize } from "./reading-size";

// The sidebar's rows read the interface size the appearance settings pick:
// before, the numbers were classes (`text-[14px]`, `lineHeight: 20`), so the
// setting moved the tabs and nothing else.
test("the sidebar rows follow the interface size", () => {
  interfaceSize.set(13);
  expect(navSize()).toBe(14);
  expect(navLine()).toBe(20);
  interfaceSize.set(18);
  expect(navSize()).toBe(19);
  expect(navLine()).toBe(25);
});
