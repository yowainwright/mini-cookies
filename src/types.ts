export interface CookieDictionary {
  [key: string]: string;
}

export interface CookieAttributes {
  days?: number;
  domain?: string;
  expires?: Date;
  isSecure?: boolean;
  isStrictSecure?: boolean;
  ["__Host-"]?: string;
  httponly?: boolean;
  ["max-age"]?: string;
  path?: string;
  samesite?: "lax" | "strict" | "none";
  secure?: boolean;
  ["__Secure-"]?: boolean;
}

export interface Options {
  debug?: boolean;
  id?: string;
}

export interface CookieStateItem {
  attrs?: CookieAttributes;
  name: string;
  value: string;
}

export interface CookieState {
  [name: string]: CookieStateItem;
}

export type State = CookieState;

export interface CookieFactory {
  get: (name: string) => string | undefined;
  set: (name: string, value: string, attrs?: CookieAttributes) => CookieFactory;
  remove: (name: string) => CookieFactory;
}

export interface StateCookieFactory extends CookieFactory {
  isDebugging: boolean;
  id: string;
  updateState: (name: string, value: string, attrs?: CookieAttributes) => StateCookieFactory;
  clearState: () => StateCookieFactory;
  review: () => CookieState;
  set: (name: string, value: string, attrs?: CookieAttributes) => StateCookieFactory;
  remove: (name: string) => StateCookieFactory;
}
