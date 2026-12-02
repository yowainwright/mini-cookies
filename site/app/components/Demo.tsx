import { useContext } from "react";

import { GlobalState, Dispatch } from "./../App";

export const Cookie = ({ name, value }: { name: string; value: string }) => {
  const dispatch = useContext(Dispatch);
  const removeLabel = `Remove ${name}`;

  const handleDelete = () => dispatch({ type: "SET_STATE", payload: { name, value: "" } });

  return (
    <figure className="mc__figure">
      <div className="mc__cookie">🍪</div>
      <div className="mc__caption">
        <div className="mc__name">{name}</div>
        <div className="mc__value">{value}</div>
      </div>
      <button className="mc__remove" aria-label={removeLabel} onClick={handleDelete}>
        x
      </button>
    </figure>
  );
};

export function Demo() {
  const cookies = useContext(GlobalState);
  const cookieList = Object.values(cookies);
  return (
    <>
      <p className="mc__desc">2. Each card below is rendered by reading from Mini-Cookies!</p>
      <div className="mc__demo">
        {cookieList.map(({ name, value }) => (
          <Cookie name={name} value={value} key={name} />
        ))}
      </div>
      <p className="mc__desc">
        *View your Document.cookies in dev-tools, application, cookies. View Mini Cookies state in
        the dev-tools, console! 👌
      </p>
    </>
  );
}
