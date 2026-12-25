/** The languages code can be coloured in: their names, and how to tell them from a fence or a file name. */

/** id (as Shiki calls it): [name to show, other names and file extensions]. */
const LANGS: Record<string, [string, string]> = {
  astro: ['Astro', ''], bat: ['Batch', 'cmd batch'], c: ['C', 'h'], clojure: ['Clojure', 'clj cljs edn'], cmake: ['CMake', ''],
  cpp: ['C++', 'c++ cc cxx hpp hh hxx ino arduino'], csharp: ['C#', 'cs c#'], css: ['CSS', ''], dart: ['Dart', ''], diff: ['Diff', 'patch'],
  docker: ['Dockerfile', 'dockerfile containerfile'], dotenv: ['.env', 'env'], elixir: ['Elixir', 'ex exs'], erlang: ['Erlang', 'erl'], fish: ['Fish', ''], fsharp: ['F#', 'fs f# fsx'],
  gdscript: ['GDScript', 'gd'], gdshader: ['Godot shader', ''], glsl: ['GLSL', 'vert frag comp'], go: ['Go', 'golang'], graphql: ['GraphQL', 'gql'], groovy: ['Groovy', 'gradle'],
  haskell: ['Haskell', 'hs'], hcl: ['HCL', ''], hlsl: ['HLSL', 'fx'], html: ['HTML', 'htm'], http: ['HTTP', ''], ini: ['INI', 'cfg conf editorconfig gitconfig'], java: ['Java', ''],
  javascript: ['JavaScript', 'js mjs cjs node'], json: ['JSON', 'webmanifest map'], json5: ['JSON5', ''], jsonc: ['JSON with comments', ''], jsonl: ['JSON lines', 'ndjson'], jsx: ['JavaScript JSX', ''], julia: ['Julia', 'jl'],
  kotlin: ['Kotlin', 'kt kts'], latex: ['LaTeX', 'tex sty'], less: ['Less', ''], lua: ['Lua', ''], luau: ['Luau', ''], make: ['Makefile', 'makefile mk'],
  markdown: ['Markdown', 'md'], matlab: ['MATLAB', ''], mdx: ['MDX', ''], mermaid: ['Mermaid', 'mmd'], nginx: ['Nginx', ''], nim: ['Nim', ''], nix: ['Nix', ''],
  'objective-c': ['Objective-C', 'objc m'], ocaml: ['OCaml', 'ml mli'], perl: ['Perl', 'pl pm'], php: ['PHP', ''], postcss: ['PostCSS', 'pcss'], powershell: ['PowerShell', 'ps1 pwsh psm1 psd1 ps'],
  prisma: ['Prisma', ''], proto: ['Protobuf', 'protobuf'], python: ['Python', 'py py3 pyi pyw'], r: ['R', ''], regex: ['Regex', 'regexp'], ruby: ['Ruby', 'rb rake gemspec'], rust: ['Rust', 'rs'],
  sass: ['Sass', ''], scala: ['Scala', 'sc'], scss: ['SCSS', ''], shellscript: ['Shell', 'sh bash zsh shell ksh'], shellsession: ['Terminal', 'console terminal'], solidity: ['Solidity', 'sol'],
  sql: ['SQL', 'mysql postgres postgresql sqlite psql'], svelte: ['Svelte', ''], swift: ['Swift', ''], terraform: ['Terraform', 'tf tfvars'], toml: ['TOML', ''],
  tsx: ['TypeScript JSX', ''], typescript: ['TypeScript', 'ts mts cts'], vb: ['Visual Basic', 'bas vbs'], vue: ['Vue', ''], wgsl: ['WGSL', ''], xml: ['XML', 'svg xsd xsl csproj props targets plist xaml rbxlx rbxmx'],
  yaml: ['YAML', 'yml'], zig: ['Zig', '']
}

const BY_NAME = new Map<string, string>()
for (const [id, [, more]] of Object.entries(LANGS)) for (const n of [id, ...more.split(' ')]) if (n) BY_NAME.set(n, id)

/** Files known by their whole name. */
const BY_FILE = new Map(Object.entries({
  dockerfile: 'docker', containerfile: 'docker', makefile: 'make', gnumakefile: 'make', 'cmakelists.txt': 'cmake', jenkinsfile: 'groovy', gemfile: 'ruby', rakefile: 'ruby', podfile: 'ruby', 'nginx.conf': 'nginx',
  '.bashrc': 'shellscript', '.zshrc': 'shellscript', '.profile': 'shellscript', '.bash_profile': 'shellscript', '.gitconfig': 'ini', '.editorconfig': 'ini', '.npmrc': 'ini',
  'tsconfig.json': 'jsonc', 'jsconfig.json': 'jsonc', '.eslintrc': 'jsonc', '.prettierrc': 'jsonc', '.babelrc': 'jsonc', 'cargo.lock': 'toml', 'poetry.lock': 'toml'
}))

/** The language of a fence ("ts", "C++"), or null when it isn't one we know. */
export const langOf = (name: string): string | null => BY_NAME.get(name.toLowerCase()) ?? null

/** The language of a file, by its name. */
export function langOfFile(path: string): string | null {
  const file = path.split(/[\\/]/).pop()!.toLowerCase()
  const known = BY_FILE.get(file)
  if (known) return known
  if (/^\.env(\.|$)/.test(file)) return 'dotenv'
  if (/^dockerfile\./.test(file)) return 'docker'
  const dot = file.lastIndexOf('.')
  return dot < 0 ? null : langOf(file.slice(dot + 1))
}

export const langName = (id: string | null): string => (id && Object.hasOwn(LANGS, id) && LANGS[id][0]) || 'Text'
