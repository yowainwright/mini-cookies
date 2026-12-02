import { createContext, useReducer, type Dispatch as ReactDispatch } from "react";
import miniCookies from "mini-cookies/state";
import { Form, Header, Docs } from "./components";

type CookieState = ReturnType<typeof cookies.review>;
type CookieAction = { type: "SET_STATE"; payload: { name: string; value: string } };

const cookies = miniCookies({ debug: true, id: "mini-cookies-demo" });
cookies.set("mini", "cookies");

export const Dispatch = createContext<ReactDispatch<CookieAction>>(() => {
  throw new Error("Missing cookie provider");
});
export const GlobalState = createContext<CookieState>({});

export default function App() {
  const initialState = cookies.review();
  const [state, dispatch] = useReducer(reducer, initialState);
  return (
    <Dispatch.Provider value={dispatch}>
      <GlobalState.Provider value={state}>
        <main className="mc">
          <section className="mc__section mc__section--display">
            <Header />
            <Form />
          </section>
          <section className="mc__section mc__section--docs">
            <Docs />
          </section>
        </main>
      </GlobalState.Provider>
    </Dispatch.Provider>
  );
}

function reducer(state: CookieState, { payload: { name, value }, type }: CookieAction) {
  switch (type) {
    case "SET_STATE":
      if (value) cookies.set(name, value);
      else cookies.remove(name);
      return cookies.review();
    default:
      return state;
  }
}
