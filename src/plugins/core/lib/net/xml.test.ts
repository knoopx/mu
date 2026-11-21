import { expect, test } from "bun:test";

import { attrs, elems, first, parseXml, text } from "./xml";

const LOCATE = `<?xml version="1.0" encoding="utf-8"?>
<consulta_dnp xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns="http://www.catastro.meh.es/">
  <control><cudnp>2</cudnp></control>
  <lrcdnp>
    <rcdnp>
      <rc><pc1>2925308</pc1><pc2>DF3822F</pc2><car>0054</car><cc1>A</cc1><cc2>I</cc2></rc>
      <dt><np>BARCELONA</np><locs><lous><lourb><dir><nv>MARINA</nv><pnp>20</pnp></dir><dp>08005</dp></lourb></lous></locs></dt>
    </rcdnp>
    <rcdnp>
      <rc><pc1>2925308</pc1><pc2>DF3822F</pc2><car>0055</car><cc1>S</cc1><cc2>O</cc2></rc>
      <dt><np>BARCELONA</np></dt>
    </rcdnp>
  </lrcdnp>
</consulta_dnp>`;

test("a repeated tag is every entry, not the first one", () => {
  const root = first(parseXml(LOCATE), "consulta_dnp");
  const rows = elems(first(root, "lrcdnp"), "rcdnp");

  expect(rows.length).toBe(2);
  expect(text(first(rows[1], "rc"), "car")).toBe("0055");
});

test("a leaf is text and a namespace is an attribute, never a value", () => {
  const root = first(parseXml(LOCATE), "consulta_dnp");

  expect(text(first(root, "control"), "cudnp")).toBe("2");
  expect(text(first(first(first(root, "lrcdnp"), "rcdnp"), "dt"), "np")).toBe(
    "BARCELONA",
  );
  expect(attrs(root)["xmlns"]).toBe("http://www.catastro.meh.es/");
});

test("an empty element and a missing one both read as nothing, not as a crash", () => {
  const root = first(parseXml("<a><b/><c>x</c></a>"), "a");

  expect(text(root, "b")).toBe("");
  expect(text(root, "nope")).toBe("");
  expect(elems(root, "nope")).toEqual([]);
});

test("an entity the service escapes comes back as the character it stands for", () => {
  const root = first(
    parseXml("<a><b>A &amp; B &lt;C&gt; 1&#233;2</b></a>"),
    "a",
  );

  expect(text(root, "b")).toBe("A & B <C> 1é2");
});
