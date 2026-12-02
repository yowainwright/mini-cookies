import miniCookies from "mini-cookies";

type CoreKeys = keyof ReturnType<typeof miniCookies>;

const coreMethods: Record<CoreKeys, true> = { get: true, set: true, remove: true };

export default coreMethods;
