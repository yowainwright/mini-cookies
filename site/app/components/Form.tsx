import { useContext, useState, type ChangeEventHandler, type FormEvent } from "react";
import { lettersOnly } from "../utils";
import { Dispatch, GlobalState } from "../App";
import { Demo } from "./Demo";

type CookieFields = typeof defaultValues;
type InputProps = {
  fields: CookieFields;
  onChange: ChangeEventHandler<HTMLInputElement>;
  disabled: boolean;
};

const defaultValues = { name: "", value: "" };
export function Form() {
  const cookies = useContext(GlobalState);
  const isFull = Object.keys(cookies).length >= 4;
  return (
    <div className="mc__container mc__container--form">
      <h2 className="mc__h2">Try it out!</h2>
      <p className="mc__desc">1. Fill out the form to add a browser cookie using mini-cookies.</p>
      <CookieForm disabled={isFull} />
      <Demo />
    </div>
  );
}

function CookieForm({ disabled }: { disabled: boolean }) {
  const { fields, handleInput, submit, submitDisabled } = useCookieForm(disabled);
  return (
    <form className="mc__form" onSubmit={submit}>
      {disabled && (
        <div className="mc__screen">
          <h2 className="mc__h2 mc__h2--shadow">Remove a cookie to enable the form!</h2>
        </div>
      )}
      <CookieInputs fields={fields} onChange={handleInput} disabled={disabled} />
      <button className="mc__button mc__button--submit" type="submit" disabled={submitDisabled}>
        Add a cookie!
      </button>
    </form>
  );
}

function CookieInputs({ fields, onChange, disabled }: InputProps) {
  return (
    <div className="mc__form-group">
      <input
        name="name"
        value={fields.name}
        required
        className="mc__input mc__input--name"
        placeholder="Input a cookie name!"
        aria-label="Cookie name"
        onChange={onChange}
        disabled={disabled}
      />
      <input
        name="value"
        value={fields.value}
        required
        className="mc__input mc__input--value"
        placeholder="Input the cookie's value!"
        aria-label="Cookie value"
        onChange={onChange}
        disabled={disabled}
      />
    </div>
  );
}

function useCookieForm(isFull: boolean) {
  const dispatch = useContext(Dispatch);
  const [fields, setFields] = useState(defaultValues);
  const submitDisabled = isFull || !fields.name || !fields.value;

  const handleInput: ChangeEventHandler<HTMLInputElement> = (event) => {
    const field = event.target.name;
    const isCookieField = field === "name" || field === "value";
    if (!isCookieField) return;
    const inputValue = lettersOnly(event.target.value);
    const isNameField = field === "name";
    const normalizedValue = isNameField ? inputValue.trim() : inputValue;
    const value = normalizedValue.slice(0, 10);
    setFields((current) => ({ ...current, [field]: value }));
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitDisabled) return;
    const { name, value } = fields;
    const payload = { name, value };
    dispatch({ type: "SET_STATE", payload });
    setFields(defaultValues);
  }

  return { fields, handleInput, submit, submitDisabled };
}
