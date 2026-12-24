// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lists the text in the source that a reader may see or hear, for checking the app's wording. It
 * reads the code, so it is a careful guess: it drops what is plainly code (routes, SQL, styles,
 * test IDs, errors for developers) and keeps the rest.
 */
import ts from 'typescript';

const fs = require('fs');
const path = require('path');

export interface ShownText {
  file: string;
  line: number;
  /** Where it sits: a JSX attribute, a property, `text` for JSX text, or the function it is in. */
  at: string;
  /** A template keeps its `${…}` parts as written. */
  text: string;
}

/** Files whose words are not the app's own: catalogues, book text, samples, tools for developers. */
const SKIPPED =
  /picksCatalog|domain\/emoji\.ts|samplePage|mistShader|migrations|data\/schema|DebugScreen|stores\/debug|FakeMesh|FakeNotifier|xmlTree|ui\/theme\.ts/;

const CODE_ATTRIBUTES =
  /^(testID|key|name|style|source|d|transform|fill|stroke|viewBox|id|href|rowGap|mode|gradientUnits|pointerEvents|accessibilityRole|importantForAccessibility|.*Style)$/;

/** Calls whose every argument is code. */
const CODE_CALLS =
  /^(console\.\w+|require|.*\.(navigate|getItem|setItem|execute\w*|getParent|addListener|query\w*|runAsync|getAllAsync)|kv\w*|navigate\w*|openTab|warn\w*)$/;

/** Calls where a plain string argument is code, but one inside an object or list may be shown. */
const CODE_ARGUMENTS =
  /\.(push|replace|replaceAll|startsWith|endsWith|includes|split|join|match|test|localeCompare)$/;

const CODE_PROPERTIES =
  /^(testID|key|kind|type|route|screen|tab|gem|collection|namespace|transform|width|height|fontFamily|words|page|url|id|threadId|channel|target|params)$/;

const SQL =
  /\b(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|PRAGMA|WHERE|SET|VALUES|FROM|JOIN|ORDER BY)\b/;

const looksShown = (text: string) =>
  /[a-zA-Z]{2,}/.test(text) &&
  (/\p{L}[^\s]*\s+\S/u.test(text) || /^[A-Z][a-z]+[a-z.…?!:]*$/.test(text)) &&
  !SQL.test(text) &&
  !/^https?:|^mailto:|^\[[\w ]+\]|^data:/.test(text) &&
  !/^[MmLlQqAaCcVvHhZz\d\s.,-]+$/.test(text);

function describe(node: ts.Node): string | null {
  let at: string | null = null;
  for (let n: ts.Node = node, p = node.parent; p; n = p, p = p.parent) {
    if (
      ts.isImportDeclaration(p) ||
      ts.isExportDeclaration(p) ||
      ts.isLiteralTypeNode(p) ||
      ts.isTemplateLiteralTypeNode(p) ||
      ts.isTaggedTemplateExpression(p) ||
      (ts.isCaseClause(p) && p.expression === n) ||
      (ts.isElementAccessExpression(p) && p.argumentExpression === n) ||
      (ts.isPropertyAssignment(p) && p.name === n) ||
      (ts.isBinaryExpression(p) &&
        /^[!=]==?$/.test(p.operatorToken.getText()))
    )
      return null;
    if (ts.isNewExpression(p) && /Error$/.test(p.expression.getText()))
      return null;
    if (ts.isCallExpression(p) && p.expression !== n) {
      const called = p.expression.getText();
      if (CODE_CALLS.test(called)) return null;
      if (n === node && CODE_ARGUMENTS.test(called)) return null;
    }
    if (ts.isJsxAttribute(p)) {
      const name = p.name.getText();
      if (CODE_ATTRIBUTES.test(name)) return null;
      at ??= name;
    }
    if (ts.isPropertyAssignment(p)) {
      const name = p.name.getText();
      if (CODE_PROPERTIES.test(name) && !at) return null;
      at ??= name;
    }
    if (!at && ts.isJsxText(node)) at = 'text';
    if (
      (ts.isFunctionDeclaration(p) || ts.isVariableDeclaration(p)) &&
      p.name
    ) {
      return at ?? p.name.getText();
    }
  }
  return at ?? '';
}

export function shownTextIn(file: string, source: string): ShownText[] {
  const tree = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found: ShownText[] = [];
  const visit = (node: ts.Node) => {
    let text: string | null = null;
    if (ts.isJsxText(node)) text = node.text.replace(/\s+/g, ' ').trim();
    else if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    )
      text = node.text;
    else if (ts.isTemplateExpression(node))
      text = node.getText().slice(1, -1).replace(/\s+/g, ' ');
    const shown =
      text &&
      (ts.isJsxText(node) ? /[a-zA-Z]{2,}/.test(text) : looksShown(text));
    if (text && shown) {
      const at = describe(node);
      if (at !== null)
        found.push({
          file,
          line: tree.getLineAndCharacterOfPosition(node.getStart()).line + 1,
          at,
          text,
        });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** Every line in `src/`, in file order. */
export function shownText(root: string): ShownText[] {
  const files: string[] = fs.readdirSync(path.join(root, 'src'), {
    recursive: true,
  });
  return files
    .filter(f => /\.tsx?$/.test(f) && !SKIPPED.test(f))
    .sort()
    .flatMap(f =>
      shownTextIn(
        `src/${f}`,
        fs.readFileSync(path.join(root, 'src', f), 'utf8'),
      ),
    );
}
