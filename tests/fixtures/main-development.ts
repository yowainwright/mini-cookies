import miniCookies from "mini-cookies";

const cookies = miniCookies({ debug: true, id: "development-types" });
cookies.set("theme", "dark");
cookies.review();
