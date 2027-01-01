import { unified } from 'unified';
import { Comment, Literal, ElementContent } from 'hast';
import { rehype } from 'rehype';
import gfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import remark2rehype from 'remark-rehype';
import remarkParse from 'remark-parse';
import stringify from 'rehype-stringify';
import rehypeAttrs from '../src/index.js';
import * as utils from '../src/utils.js';

const mrkStr = "<!--rehype:title=Rehype Attrs-->\n```js\nconsole.log('')\n```"

describe('element defaults', () => {
  const elements = { p: { className: 'regularText' }, h1: { title: 'Heading' } };
  const processor = rehype().data('settings', { fragment: true }).use(rehypeAttrs, { properties: 'attr', elements });

  it('stores className on the element before HTML serialization', () => {
    const tree = processor.runSync(processor.parse('<p>text</p>'));
    const paragraph = tree.children[0];
    expect(paragraph.type === 'element' && paragraph.properties.className).toBe('regularText');
    expect(processor.stringify(tree)).toEqual('<p class="regularText">text</p>');
  });

  it('applies defaults by tag, including nested elements without comments', () => {
    expect(processor.processSync('<div><h1>Title</h1><p>Text</p></div>').toString())
      .toEqual('<div><h1 title="Heading">Title</h1><p class="regularText">Text</p></div>');
  });

  it('keeps explicit properties and lets comments override defaults', () => {
    expect(processor.processSync('<p class="custom">A</p><p>B</p><!--rehype:className=special-->').toString())
      .toEqual('<p class="custom">A</p><p class="special">B</p><!--rehype:className=special-->');
    expect(elements.p.className).toBe('regularText');
  });
});

describe('rehype-attr type raw test case', () => {
  [
    {
      title: 'options="attr" - Header <h1> `#`',
      markdown: '# This is a title\n <!--rehype:style=color:pink;-->',
      expected: '<h1 style="color:pink;">This is a title</h1>\n&#x3C;!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - Code - not config 7',
      markdown: '<!--rehype:-->\n```js\nconsole.log("")\n```',
      expected: '&#x3C;!--rehype:-->\n<pre><code class="language-js">console.log("")\n</code></pre>',
    },
  ].forEach((data, idx) => {
    it(data.title, async () => {
      const htmlStr = unified()
        .use(remarkParse)
        .use(remark2rehype, { allowDangerousHtml: true })
        // _____⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️________
        // .use(rehypeRaw)
        .use(rehypeAttrs, { properties: 'attr' })
        .use(stringify)
        .processSync(data.markdown)
        .toString()
        expect(htmlStr).toEqual(data.expected);
    });
  });
})

describe('rehype-attr function test case', () => {
  it('getCommentObject', async () => {
    expect(utils.getCommentObject({} as Comment)).toEqual({ });
    expect(utils.getCommentObject({ value: '<!--rehype:title=Rehype Attrs-->' } as Comment)).toEqual({ title: 'Rehype Attrs' });
    expect(utils.getCommentObject({ value: '{*rehype:title=Rehype Attrs*}' } as Comment)).toEqual({ "{*rehype:title": "Rehype Attrs*}" });
    const commentStart: string = "\\{\\*", commentEnd: string = "\\*\\}";
    expect(utils.getCommentObject({ value: '{*rehype:title=Rehype Attrs*}' } as Comment, commentStart, commentEnd)).toEqual({ title: 'Rehype Attrs' });
    expect(utils.getCommentObject({ value: '{*rehype:title=Rehype Attrs*} hello world {* hi *}' } as Comment, commentStart, commentEnd)).toEqual({ title: 'Rehype Attrs' });
    expect(utils.getCommentObject({ value: '{*rehype:title=Rehype Attrs--> hello world }' } as Comment, commentStart, commentEnd)).toEqual({ "{*rehype:title": "Rehype Attrs--> hello world }" });
    expect(utils.getCommentObject({ value: '{*rehype:title=Rehype Attrs*}' } as Comment, "[", "[")).toEqual({});
    expect(utils.getCommentObject({ value: 'rehype:title=title3' } as Comment)).toEqual({ title: "title3" });
  });
  it('getCommentObject coerces only finite numbers that round-trip', () => {
    const cases: Array<{ raw: string; key: string; expected: string | number | boolean }> = [
      { raw: 'title=', key: 'title', expected: '' },
      { raw: 'title= ', key: 'title', expected: ' ' },
      { raw: 'title=   ', key: 'title', expected: '   ' },
      { raw: 'title=\t', key: 'title', expected: '\t' },
      { raw: 'data-version=1.10', key: 'data-version', expected: '1.10' },
      { raw: 'data-version=0.10', key: 'data-version', expected: '0.10' },
      { raw: 'data-version=1.0', key: 'data-version', expected: '1.0' },
      { raw: 'data-version=0.0', key: 'data-version', expected: '0.0' },
      { raw: 'data-version=1.', key: 'data-version', expected: '1.' },
      { raw: 'data-version=.5', key: 'data-version', expected: '.5' },
      { raw: 'data-version=1.5', key: 'data-version', expected: 1.5 },
      { raw: 'data-version=-1.50', key: 'data-version', expected: '-1.50' },
      { raw: 'data-id=12345678901234567890', key: 'data-id', expected: '12345678901234567890' },
      { raw: 'data-id=9007199254740993', key: 'data-id', expected: '9007199254740993' },
      { raw: 'data-id=9007199254740992', key: 'data-id', expected: 9007199254740992 },
      { raw: 'data-id=9007199254740991', key: 'data-id', expected: 9007199254740991 },
      { raw: 'title=1e3', key: 'title', expected: '1e3' },
      { raw: 'title=1E3', key: 'title', expected: '1E3' },
      { raw: 'title=1e0', key: 'title', expected: '1e0' },
      { raw: 'title=0e0', key: 'title', expected: '0e0' },
      { raw: 'title=1e-7', key: 'title', expected: 1e-7 },
      { raw: 'title=1e+21', key: 'title', expected: 1e+21 },
      { raw: 'data-x=+5', key: 'data-x', expected: '+5' },
      { raw: 'data-x=+1.5', key: 'data-x', expected: '+1.5' },
      { raw: 'data-x=+0', key: 'data-x', expected: '+0' },
      { raw: 'data-x=-0', key: 'data-x', expected: '-0' },
      { raw: 'data-x=-5', key: 'data-x', expected: -5 },
      { raw: 'data-x=0', key: 'data-x', expected: 0 },
      { raw: 'data-x=0.5', key: 'data-x', expected: 0.5 },
      { raw: 'data-x=213', key: 'data-x', expected: 213 },
      { raw: 'data-x=0213', key: 'data-x', expected: '0213' },
      { raw: 'data-x=08', key: 'data-x', expected: '08' },
      { raw: 'data-x=00', key: 'data-x', expected: '00' },
      { raw: 'data-x= 5', key: 'data-x', expected: ' 5' },
      { raw: 'data-x=5 ', key: 'data-x', expected: '5 ' },
      { raw: 'data-hex=0x10', key: 'data-hex', expected: '0x10' },
      { raw: 'data-hex=0o10', key: 'data-hex', expected: '0o10' },
      { raw: 'data-hex=0b10', key: 'data-hex', expected: '0b10' },
      { raw: 'data-n=1_000', key: 'data-n', expected: '1_000' },
      { raw: 'title=Infinity', key: 'title', expected: 'Infinity' },
      { raw: 'title=-Infinity', key: 'title', expected: '-Infinity' },
      { raw: 'title=NaN', key: 'title', expected: 'NaN' },
      { raw: 'title=１', key: 'title', expected: '１' },
      { raw: 'data-bool=true', key: 'data-bool', expected: true },
      { raw: 'data-bool=false', key: 'data-bool', expected: false },
      { raw: 'data-bool=TRUE', key: 'data-bool', expected: 'TRUE' },
      { raw: 'data-bool=False', key: 'data-bool', expected: 'False' },
    ];
    cases.forEach(({ raw, key, expected }) => {
      const result = utils.getCommentObject({ value: `<!--rehype:${raw}-->` } as Comment);
      expect(result).toEqual({ [key]: expected });
      expect(typeof result[key]).toBe(typeof expected);
    });
    expect(utils.getCommentObject({ value: '<!--rehype:title=&data-num=213&data-version=1.10-->' } as Comment)).toEqual({
      title: '',
      'data-num': 213,
      'data-version': '1.10',
    });
  });
  it('prevChild', async () => {
    expect(utils.prevChild(undefined, 0)).toBeUndefined()
    expect(utils.prevChild(undefined, -1)).toBeUndefined()
    expect(utils.prevChild([ { type: 'comment', value: 'rehype:title=Rehype Attrs' }, { type: 'text', value: '\n' } ], 1)).toEqual({ type: "comment", value: "rehype:title=Rehype Attrs" })
    expect(utils.prevChild([ { type: 'comment', value: 'rehype:title=Rehype Attrs' }, { type: 'text' } ] as Literal[], 1)).toEqual({ type: "comment", value: "rehype:title=Rehype Attrs" })
    expect(utils.prevChild([ { type: 'text', value: '\n' }, { type: 'comment', value: 'rehype:title=Rehype Attrs' } ], 2)).toEqual({ type: "comment", value: "rehype:title=Rehype Attrs" })
  });
  it('nextChild', async () => {
    expect(utils.nextChild(undefined, 0)).toBeUndefined()
    expect(utils.nextChild(undefined, -1)).toBeUndefined()
    expect(utils.nextChild([ { type: 'elment', value: 'rehype:title=Rehype Attrs' } ] as unknown as ElementContent[], 0)).toBeUndefined()
    expect(utils.nextChild([ { type: 'text' }, { type: 'comment', value: 'rehype:title=Rehype Attrs' } ] as ElementContent[], 0)).toEqual({ type: "comment", value: "rehype:title=Rehype Attrs" })
    expect(utils.nextChild([ { type: 'text', value: '\n' }, { type: 'comment', value: 'rehype:title=Rehype Attrs' } ], 0)).toEqual({ type: "comment", value: "rehype:title=Rehype Attrs" })
    expect(utils.nextChild([ { type: 'text', value: '\n' }, { type: 'text', value: '' }, { type: 'element', tagName: 'pre' } ] as ElementContent[], 0, 'pre')).toEqual({ type: 'element', tagName: 'pre' })
    expect(utils.nextChild([ { type: 'element', tagName: 'pre' }, { type: 'comment', tagName: 'rehype:title=Rehype' } ] as ElementContent[], 0, 'pre')).toBeUndefined()
    expect(utils.nextChild([ { type: 'comment', tagName: 'rehype:title=Rehype' }, { type: 'element', tagName: 'pre' } ] as ElementContent[], 0, 'pre')).toEqual({ type: 'element', tagName: 'pre' })
    expect(utils.nextChild([ { type: 'comment', tagName: 'rehype:title=Rehype' }, { type: 'element', tagName: 'pre' } ] as ElementContent[], 0, undefined)).toBeUndefined()
  });
  it('propertiesHandle', async () => {
    expect(utils.propertiesHandle({}, {})).toEqual({
      'data-config': {
        rehyp: true
      }
    });
    expect(utils.propertiesHandle(null, {})).toEqual({
      'data-config': {
        rehyp: true
      }
    });
    expect(utils.propertiesHandle(null, {}, 'string')).toEqual({
      'data-config': '{\"rehyp\":true}'
    });
    expect(utils.propertiesHandle(null, {}, 'string')).toEqual({
      'data-config': '{\"rehyp\":true}'
    });
    expect(utils.propertiesHandle(null, (null as unknown as undefined), 'string')).toEqual({
      'data-config': '{\"rehyp\":true}'
    });
    expect(utils.propertiesHandle(null, (null as unknown as undefined), 'attr')).toEqual({});
    expect(utils.propertiesHandle(null, { a: 1 }, 'attr')).toEqual({ a: 1 });
  });
})

describe('rehype-attr test case', () => {
  it('default codeBlockParames=false', async () => {
    const mrkStr2 = "### title\n<!--rehype:title=title3-->\n```js\nconsole.log('')\n```"
    const expected = `<h3 title="title3">title</h3>\n<!--rehype:title=title3-->\n<pre><code class="language-js">console.log('')\n</code></pre>`
    const htmlStr = unified()
      .use(remarkParse)
      .use(remark2rehype, { allowDangerousHtml: true })
      .use(rehypeRaw)
      .use(rehypeAttrs, {
        properties: 'attr',
        codeBlockParames: false
      })
      .use(stringify)
      .processSync(mrkStr2)
      .toString()
      expect(htmlStr).toEqual(expected);
  });

  it('default codeBlockParames=true', async () => {
    const mrkStr2 = "### title\n<!--rehype:title=title3-->\n```js\nconsole.log('')\n```"
    const expected = `<h3 title="title3">title</h3>\n<!--rehype:title=title3-->\n<pre data-type="rehyp"><code class="language-js" title="title3">console.log('')\n</code></pre>`
    const htmlStr = unified()
      .use(remarkParse)
      .use(remark2rehype, { allowDangerousHtml: true })
      .use(rehypeRaw)
      .use(rehypeAttrs, {
        properties: 'attr',
        codeBlockParames: true
      })
      .use(stringify)
      .processSync(mrkStr2)
      .toString()
      expect(htmlStr).toEqual(expected);
  });

  it('default codeBlockParames=false', async () => {
    const expected = `<!--rehype:title=Rehype Attrs-->\n<pre><code class="language-js">console.log('')\n</code></pre>`
    const htmlStr = unified()
      .use(remarkParse)
      .use(remark2rehype, { allowDangerousHtml: true })
      .use(rehypeRaw)
      .use(rehypeAttrs, { codeBlockParames: false })
      .use(stringify)
      .processSync(mrkStr)
      .toString()
      expect(htmlStr).toEqual(expected);
  });

  it('default options="data"', async () => {
    const expected = `<!--rehype:title=Rehype Attrs-->\n<pre data-type="rehyp"><code class="language-js" data-config="[object Object]">console.log('')\n</code></pre>`
    const htmlStr = unified()
      .use(remarkParse)
      .use(remark2rehype, { allowDangerousHtml: true })
      .use(rehypeRaw)
      .use(rehypeAttrs)
      .use(stringify)
      .processSync(mrkStr)
      .toString()
      expect(htmlStr).toEqual(expected);
  });
  it('options="string"', async () => {
    const expected = `<!--rehype:title=Rehype Attrs-->\n<pre data-type="rehyp"><code class="language-js" data-config="{&#x22;title&#x22;:&#x22;Rehype Attrs&#x22;,&#x22;rehyp&#x22;:true}">console.log('')\n</code></pre>`
    const htmlStr = unified()
      .use(remarkParse)
      .use(remark2rehype, { allowDangerousHtml: true })
      .use(rehypeRaw)
      .use(rehypeAttrs, { properties: 'string' })
      .use(stringify)
      .processSync(mrkStr)
      .toString()
      expect(htmlStr).toEqual(expected);
  });

  it('options="string" - Multiple value settings', async () => {
    const markdown = "<!--rehype:title=Rehype Attrs-->\n```js\nconsole.log('1')\n```\n\n```js\nconsole.log('2')\n```\n\n<!--rehype:title=Rehype Attrs Sub-->\n```js\nconsole.log('3')\n```\n"
    const expected = `<!--rehype:title=Rehype Attrs-->\n<pre data-type="rehyp"><code class="language-js" data-config="{&#x22;title&#x22;:&#x22;Rehype Attrs&#x22;,&#x22;rehyp&#x22;:true}">console.log('1')\n</code></pre>\n<pre data-config="{&#x22;title&#x22;:&#x22;Rehype Attrs Sub&#x22;,&#x22;rehyp&#x22;:true}"><code class="language-js">console.log('2')\n</code></pre>\n<!--rehype:title=Rehype Attrs Sub-->\n<pre data-type="rehyp"><code class="language-js" data-config="{&#x22;title&#x22;:&#x22;Rehype Attrs Sub&#x22;,&#x22;rehyp&#x22;:true}">console.log('3')\n</code></pre>`
    const htmlStr = unified()
      .use(remarkParse)
      .use(remark2rehype, { allowDangerousHtml: true })
      .use(rehypeRaw)
      .use(rehypeAttrs, { properties: 'string' })
      .use(stringify)
      .processSync(markdown)
      .toString()
      expect(htmlStr).toEqual(expected);
  });

  [
    {
      title: 'options="attr" - Table',
      markdown: '| Property | Description |\n |---- |---- |\n | 1 | 2 |\n\n<!--rehype:border=1-->',
      expected: `<table border="1">
<thead>
<tr>
<th>Property</th>
<th>Description</th>
</tr>
</thead>
<tbody>
<tr>
<td>1</td>
<td>2</td>
</tr>
</tbody>
</table>
<!--rehype:border=1-->`,
    }, {
      title: 'options="attr" - Table 2 `\\n\\n` ???',
      markdown: '| Property | Description |\n |---- |---- |\n | 1 | 2 |\n<!--rehype:border=1-->',
      expected: `<table border="1">
<thead>
<tr>
<th>Property</th>
<th>Description</th>
</tr>
</thead>
<tbody>
<tr>
<td>1</td>
<td>2</td>
</tr>
</tbody>
</table>
<!--rehype:border=1-->`,
    }
  ].forEach((data, idx) => {
    it(data.title, async () => {
      const htmlStr = unified()
        .use(remarkParse)
        .use(gfm)
        .use(remark2rehype, { allowDangerousHtml: true })
        .use(rehypeRaw)
        .use(rehypeAttrs, { properties: 'attr' })
        .use(stringify)
        .processSync(data.markdown)
        .toString()
        expect(htmlStr.replace(/^\n+/, '')).toEqual(data.expected);
    });
  });

  [
    {
      title: 'options="attr" - not config 1',
      markdown: 'test\n<!--title=Rehype Attrs-->',
      expected: '<p>test</p>\n<!--title=Rehype Attrs-->',
    },
    {
      title: 'options="attr" - not config 2',
      markdown: 'test',
      expected: '<p>test</p>',
    },
    {
      title: 'options="attr" - not config 3',
      markdown: 'test\n<!---->',
      expected: '<p>test</p>\n<!---->',
    },
    {
      title: 'options="attr" - not config 4',
      markdown: 'test\n<!--rehype:-->',
      expected: '<p>test</p>\n<!--rehype:-->',
    },
    {
      title: 'options="attr" - not config 5',
      markdown: 'test\n<!--rehype-->',
      expected: '<p>test</p>\n<!--rehype-->',
    },
    {
      title: 'options="attr" - not config 6',
      markdown: 'test\n<!--rehype:a&-->',
      expected: '<p>test</p>\n<!--rehype:a&-->',
    },
    {
      title: 'options="attr" - Code - not config 7',
      markdown: '<!--rehype:-->\n```js\nconsole.log("")\n```',
      expected: '<!--rehype:-->\n<pre><code class="language-js">console.log("")\n</code></pre>',
    },
    {
      title: 'options="attr" - Code - not config 8',
      markdown: '<!--wrehype:a=1-->\n```js\nconsole.log("")\n```',
      expected: '<!--wrehype:a=1-->\n<pre><code class="language-js">console.log("")\n</code></pre>',
    },
    {
      title: 'options="attr" - not config 8',
      markdown: 'test\n<!--23rehype:a=1&-->',
      expected: '<p>test</p>\n<!--23rehype:a=1&-->',
    },
    {
      title: 'options="attr" - Code',
      markdown: '<!--rehype:title=Rehype Attrs-->\n```js\nconsole.log("")\n```',
      expected: '<!--rehype:title=Rehype Attrs-->\n<pre data-type="rehyp"><code class="language-js" title="Rehype Attrs">console.log("")\n</code></pre>',
    },
    {
      title: 'options="attr" - Code - stting attr',
      markdown: '```js\nconsole.log("")\n```\n<!--rehype:title=Rehype Attrs-->',
      expected: '<pre title="Rehype Attrs"><code class="language-js">console.log("")\n</code></pre>\n<!--rehype:title=Rehype Attrs-->',
    },
    {
      title: 'options="attr" - Code - 1',
      markdown: 'test\n<!--rehype:title=Rehype Attrs-->\n```js\nconsole.log("")\n```',
      expected: '<p title="Rehype Attrs">test</p>\n<!--rehype:title=Rehype Attrs-->\n<pre data-type="rehyp"><code class="language-js" title="Rehype Attrs">console.log("")\n</code></pre>',
    },
    {
      title: 'options="attr" - Code - 2',
      markdown: 'test\n<!--rehype:title=Hello World-->\n<!--rehype:title=Rehype Attrs-->\n```js\nconsole.log("")\n```',
      expected: '<p title="Hello World">test</p>\n<!--rehype:title=Hello World-->\n<!--rehype:title=Rehype Attrs-->\n<pre data-type="rehyp"><code class="language-js" title="Rehype Attrs">console.log("")\n</code></pre>',
    },
    {
      title: 'options="attr" - Code - 3',
      markdown: 'test\n\n<!--rehype:title=Rehype Attrs-->\n```js\nconsole.log("")\n```',
      expected: '<p title="Rehype Attrs">test</p>\n<!--rehype:title=Rehype Attrs-->\n<pre data-type="rehyp"><code class="language-js" title="Rehype Attrs">console.log("")\n</code></pre>',
    },
    {
      title: 'options="attr" - Emphasis <em>',
      markdown: 'Npm stand for *node*<!--rehype:style=color: red--> packet manager.',
      expected: '<p>Npm stand for <em style="color: red">node</em><!--rehype:style=color: red--> packet manager.</p>',
    },
    {
      title: 'options="attr" - Strong <strong>',
      markdown: 'This is a **Unicorn**<!--rehype:style=color: grey-->',
      expected: '<p>This is a <strong style="color: grey">Unicorn</strong><!--rehype:style=color: grey--></p>',
    },
    {
      title: 'options="attr" - Links <a>',
      markdown: '[github](https://github.com)<!--rehype:rel=external-->',
      expected: '<p><a href="https://github.com" rel="external">github</a><!--rehype:rel=external--></p>',
    },
    {
      title: 'options="attr" - Header <h1> `====`',
      markdown: 'This is a title\n====\n<!--rehype:style=color:pink;-->',
      expected: '<h1 style="color:pink;">This is a title</h1>\n<!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - Header <h2> `----`',
      markdown: 'This is a title\n----\n<!--rehype:style=color:pink;-->',
      expected: '<h2 style="color:pink;">This is a title</h2>\n<!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - Header <h1> `#`',
      markdown: '# This is a title\n<!--rehype:style=color:pink;-->',
      expected: '<h1 style="color:pink;">This is a title</h1>\n<!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - Header <h1> `#` - Multiple value settings',
      markdown: '# This is a title\n<!--rehype:style=color:pink;-->\n# This is a title\n<!--rehype:style=color:red;-->\n',
      expected: '<h1 style="color:pink;">This is a title</h1>\n<!--rehype:style=color:pink;-->\n<h1 style="color:red;">This is a title</h1>\n<!--rehype:style=color:red;-->',
    },
    {
      title: 'options="attr" - Header <h2> `##`',
      markdown: '## This is a title\n<!--rehype:style=color:pink;-->',
      expected: '<h2 style="color:pink;">This is a title</h2>\n<!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - Header <h3> `###`',
      markdown: '### This is a title\n<!--rehype:style=color:pink;-->',
      expected: '<h3 style="color:pink;">This is a title</h3>\n<!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - Header <h4> `####`',
      markdown: '#### This is a title\n<!--rehype:style=color:pink;-->',
      expected: '<h4 style="color:pink;">This is a title</h4>\n<!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - <p>',
      markdown: 'This is the content\n<!--rehype:style=color:pink;-->',
      expected: '<p style="color:pink;">This is the content</p>\n<!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - inlne code <code>',
      markdown: 'This is the `content`<!--rehype:style=color:pink;-->',
      expected: '<p>This is the <code style="color:pink;">content</code><!--rehype:style=color:pink;--></p>',
    },
    {
      title: 'options="attr" - <img> `![alt](img)`',
      markdown: '![alt](img)<!--rehype:style=width:100px;-->',
      expected: '<p><img src=\"img\" alt=\"alt\" style=\"width:100px;\"><!--rehype:style=width:100px;--></p>',
    },
    {
      title: 'options="attr" - <ul> `- list`',
      markdown: '- list \n<!--rehype:style=width:100px;-->',
      expected: '<ul style="width:100px;">\n<li>list</li>\n</ul>\n<!--rehype:style=width:100px;-->',
    },

    {
      title: 'options="attr" - test parameter value type ',
      markdown: '#### This is a title\n<!--rehype:data-bool=true&data-bool2=false&data-num=213&data-num1=0213&data-str=2s13-->',
      expected: '<h4 data-bool data-num="213" data-num1="0213" data-str="2s13">This is a title</h4>\n<!--rehype:data-bool=true&data-bool2=false&data-num=213&data-num1=0213&data-str=2s13-->',
    },
    {
      title: 'options="attr" - test identifier',
      markdown: '#### This is a title\n<!--wwww:data-bool=true-->',
      expected: '<h4>This is a title</h4>\n<!--wwww:data-bool=true-->',
    },
    {
      title: 'options="attr" - test identifier',
      markdown: '#### This is a title\n<!--rehype:style=background-color: rgb(235 217 78/var(--bg-opacity));-->',
      expected: '<h4 style="background-color: rgb(235 217 78/var(--bg-opacity));">This is a title</h4>\n<!--rehype:style=background-color: rgb(235 217 78/var(--bg-opacity));-->',
    },
    {
      title: 'options="attr" - test identifier',
      markdown: '#### This is a title\n<!--rehype:className=test test2-->',
      expected: '<h4 class="test test2">This is a title</h4>\n<!--rehype:className=test test2-->',
    },
    {
      title: 'options="attr" - <li> `- list 1111`',
      markdown: '- hello<!--rehype:data-testid=1111-->\n- world<!--rehype:data-testid=2222-->',
      expected: '<ul>\n<li data-testid="1111">hello<!--rehype:data-testid=1111--></li>\n<li data-testid="2222">world<!--rehype:data-testid=2222--></li>\n</ul>',
    },
  ].forEach((data, idx) => {
    it(data.title, async () => {
      const htmlStr = unified()
        .use(remarkParse)
        .use(remark2rehype, { allowDangerousHtml: true })
        .use(rehypeRaw)
        .use(rehypeAttrs, { properties: 'attr' })
        .use(stringify)
        .processSync(data.markdown)
        .toString()
        expect(htmlStr).toEqual(data.expected);
    });
  });

  [
    {
      title: 'options="attr" - Delete <del> `~~Text~~`',
      markdown: 'This is a ~~title~~<!--rehype:style=color:pink;-->',
      expected: '<p>This is a <del style="color:pink;">title</del><!--rehype:style=color:pink;--></p>',
    }
  ].forEach((data, idx) => {
    it(data.title, async () => {
      const htmlStr = unified()
        .use(remarkParse)
        .use(gfm)
        .use(remark2rehype, { allowDangerousHtml: true })
        .use(rehypeRaw)
        .use(rehypeAttrs, { properties: 'attr' })
        .use(stringify)
        .processSync(data.markdown)
        .toString()
        expect(htmlStr).toEqual(data.expected);
    });
  });


  [
    {
      title: 'options="attr" - <p>',
      markdown: '<p class="hello">text</p><!--rehype:className=text-->',
      expected: '<p class="text">text</p><!--rehype:className=text-->',
    },
    {
      title: 'options="attr" - <p> ???????????xxxxxxx',
      markdown: '<p class="hello">text</p><!--rehype:class=text-->',
      expected: '<p class="hello" class="text">text</p><!--rehype:class=text-->',
    },
    {
      title: 'options="attr" - <p>',
      markdown: '<p>text</p><!--rehype:id=text-->',
      expected: '<p id="text">text</p><!--rehype:id=text-->',
    },
    {
      title: 'options="attr" - <b>',
      markdown: '<b>Title</b><!--rehype:style=color:pink;&data-name=kenny-->',
      expected: '<b style="color:pink;" data-name="kenny">Title</b><!--rehype:style=color:pink;&data-name=kenny-->',
    },
    {
      title: 'options="attr" - <i>',
      markdown: '<i>Title</i><!--rehype:style=color:pink;-->',
      expected: '<i style="color:pink;">Title</i><!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - <kbd>',
      markdown: '<kbd>R</kbd><!--rehype:style=color:pink;-->',
      expected: '<kbd style="color:pink;">R</kbd><!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - <strong>',
      markdown: 'This is a <strong>Unicorn</strong><!--rehype:style=color: grey-->',
      expected: 'This is a <strong style="color: grey">Unicorn</strong><!--rehype:style=color: grey-->',
    },
    {
      title: 'options="attr" - <code>',
      markdown: 'This is the <code>content</code><!--rehype:style=color:pink;-->',
      expected: 'This is the <code style="color:pink;">content</code><!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - <blockquote>',
      markdown: '<blockquote>content</blockquote><!--rehype:style=color:pink;-->',
      expected: '<blockquote style="color:pink;">content</blockquote><!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - <li> `- list`',
      markdown: '<ul>\n<li>hello world!</li><!--rehype:data-testid=111-->\n</ul>',
      expected: '<ul>\n<li data-testid="111">hello world!</li><!--rehype:data-testid=111-->\n</ul>',
    },
    {
      title: 'options="attr" - <ol>',
      markdown: '<ol><li>Red</li><li>Green</li></ol><!--rehype:style=color:pink;-->',
      expected: '<ol style="color:pink;"><li>Red</li><li>Green</li></ol><!--rehype:style=color:pink;-->',
    },
    {
      title: 'options="attr" - <a>',
      markdown: '<a href="https://github.com">github</a><!--rehype:rel=external&style=color:pink;&data-name=kenny-->',
      expected: '<a href="https://github.com" rel="external" style="color:pink;" data-name="kenny">github</a><!--rehype:rel=external&style=color:pink;&data-name=kenny-->',
    }
  ].forEach((data, idx) => {
    it(data.title, async () => {
      const htmlStr = rehype()
        .data('settings', { fragment: true })
        .use(rehypeAttrs, { properties: 'attr' })
        .processSync(data.markdown)
        .toString()
        expect(htmlStr).toEqual(data.expected);
    });
  });

  [
    {
      title: 'options="attr" - <p>',
      markdown: '<p class="hello">text</p>{*rehype:className=text*}',
      expected: '<p class="text">text</p>{*rehype:className=text*}',
    },
    {
      title: 'options="attr" - <p>',
      markdown: '<p class="hello">text</p>{*rehype:className=text*} hello',
      expected: '<p class="text">text</p>{*rehype:className=text*} hello',
    }
  ].forEach((data, idx) => {
    it(data.title, async () => {
      const htmlStr = rehype()
        .data('settings', { fragment: true })
        .use(rehypeAttrs, { properties: 'attr', commentStart: '\\{\\*', commentEnd: '\\*\\}' })
        .processSync(data.markdown)
        .toString()
        expect(htmlStr).toEqual(data.expected);
    });
  });

});

describe('rehype-attr attribute value coercion', () => {
  const render = (attrs: string, properties: 'attr' | 'string' = 'attr') =>
    rehype()
      .data('settings', { fragment: true })
      .use(rehypeAttrs, { properties })
      .processSync(`<a href="/x">x</a><!--rehype:${attrs}-->`)
      .toString();

  [
    { attrs: 'title=', expected: '<a href="/x" title="">x</a><!--rehype:title=-->' },
    { attrs: 'title= ', expected: '<a href="/x" title=" ">x</a><!--rehype:title= -->' },
    { attrs: 'data-version=1.10', expected: '<a href="/x" data-version="1.10">x</a><!--rehype:data-version=1.10-->' },
    { attrs: 'data-version=0.10', expected: '<a href="/x" data-version="0.10">x</a><!--rehype:data-version=0.10-->' },
    { attrs: 'data-version=1.0', expected: '<a href="/x" data-version="1.0">x</a><!--rehype:data-version=1.0-->' },
    { attrs: 'data-id=12345678901234567890', expected: '<a href="/x" data-id="12345678901234567890">x</a><!--rehype:data-id=12345678901234567890-->' },
    { attrs: 'data-id=9007199254740993', expected: '<a href="/x" data-id="9007199254740993">x</a><!--rehype:data-id=9007199254740993-->' },
    { attrs: 'title=1e3', expected: '<a href="/x" title="1e3">x</a><!--rehype:title=1e3-->' },
    { attrs: 'data-x=+5', expected: '<a href="/x" data-x="+5">x</a><!--rehype:data-x=+5-->' },
    { attrs: 'data-x=-0', expected: '<a href="/x" data-x="-0">x</a><!--rehype:data-x=-0-->' },
    { attrs: 'title=Infinity', expected: '<a href="/x" title="Infinity">x</a><!--rehype:title=Infinity-->' },
    { attrs: 'title=-Infinity', expected: '<a href="/x" title="-Infinity">x</a><!--rehype:title=-Infinity-->' },
    { attrs: 'title=NaN', expected: '<a href="/x" title="NaN">x</a><!--rehype:title=NaN-->' },
    { attrs: 'data-hex=0x10', expected: '<a href="/x" data-hex="0x10">x</a><!--rehype:data-hex=0x10-->' },
    { attrs: 'data-n=0213', expected: '<a href="/x" data-n="0213">x</a><!--rehype:data-n=0213-->' },
    { attrs: 'data-n=213', expected: '<a href="/x" data-n="213">x</a><!--rehype:data-n=213-->' },
    { attrs: 'data-n=0', expected: '<a href="/x" data-n="0">x</a><!--rehype:data-n=0-->' },
    { attrs: 'data-n=-5', expected: '<a href="/x" data-n="-5">x</a><!--rehype:data-n=-5-->' },
    { attrs: 'data-bool=true', expected: '<a href="/x" data-bool>x</a><!--rehype:data-bool=true-->' },
    { attrs: 'data-bool=false', expected: '<a href="/x">x</a><!--rehype:data-bool=false-->' },
    {
      attrs: 'title=&data-version=1.10&data-num=213',
      expected: '<a href="/x" title="" data-version="1.10" data-num="213">x</a><!--rehype:title=&data-version=1.10&data-num=213-->',
    },
  ].forEach(({ attrs, expected }) => {
    it(`attr mode preserves ${attrs}`, () => {
      expect(render(attrs)).toEqual(expected);
    });
  });

  [
    {
      attrs: 'title=',
      expected: '<a href="/x" data-config="{&#x22;title&#x22;:&#x22;&#x22;,&#x22;rehyp&#x22;:true}">x</a><!--rehype:title=-->',
    },
    {
      attrs: 'title=Infinity',
      expected: '<a href="/x" data-config="{&#x22;title&#x22;:&#x22;Infinity&#x22;,&#x22;rehyp&#x22;:true}">x</a><!--rehype:title=Infinity-->',
    },
    {
      attrs: 'data-version=1.10',
      expected: '<a href="/x" data-config="{&#x22;data-version&#x22;:&#x22;1.10&#x22;,&#x22;rehyp&#x22;:true}">x</a><!--rehype:data-version=1.10-->',
    },
    {
      attrs: 'data-id=12345678901234567890',
      expected: '<a href="/x" data-config="{&#x22;data-id&#x22;:&#x22;12345678901234567890&#x22;,&#x22;rehyp&#x22;:true}">x</a><!--rehype:data-id=12345678901234567890-->',
    },
    {
      attrs: 'title=1e3',
      expected: '<a href="/x" data-config="{&#x22;title&#x22;:&#x22;1e3&#x22;,&#x22;rehyp&#x22;:true}">x</a><!--rehype:title=1e3-->',
    },
    {
      attrs: 'data-x=+5',
      expected: '<a href="/x" data-config="{&#x22;data-x&#x22;:&#x22;+5&#x22;,&#x22;rehyp&#x22;:true}">x</a><!--rehype:data-x=+5-->',
    },
    {
      attrs: 'data-num=213',
      expected: '<a href="/x" data-config="{&#x22;data-num&#x22;:213,&#x22;rehyp&#x22;:true}">x</a><!--rehype:data-num=213-->',
    },
    {
      attrs: 'data-bool=true&data-bool2=false',
      expected: '<a href="/x" data-config="{&#x22;data-bool&#x22;:true,&#x22;data-bool2&#x22;:false,&#x22;rehyp&#x22;:true}">x</a><!--rehype:data-bool=true&data-bool2=false-->',
    },
  ].forEach(({ attrs, expected }) => {
    it(`string mode preserves ${attrs}`, () => {
      expect(render(attrs, 'string')).toEqual(expected);
    });
  });
});

