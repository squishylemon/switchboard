// node --test src/main/officeWrites.test.ts
// Which files a command names as the ones it writes to. A wrong one would put a wrong name on a file.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { writtenBy } from './officeWrites.ts'

const HOME = process.platform === 'win32' ? 'C:/work/game' : '/work/game'
const names = (command: string, sure = false) => writtenBy(command, HOME, sure).map((p) => p.slice(resolve(HOME).length + 1).replaceAll('\\', '/')).sort()
const is = (command: string, ...want: string[]) => assert.deepEqual(names(command), want, command)

test('in place, redirected, copied and removed', () => {
  is(`sed -i 's/a > b/c/' src/a.ts`, 'src/a.ts')
  is(`sed -i.bak -e 's/a/b/' -e 's/c/d/' a.ts "b c.ts"`, 'a.ts', 'b c.ts')
  is(`sed -n 1,5p a.ts`)
  is(`perl -pi -e 's/a/b/' x.txt y.txt`, 'x.txt', 'y.txt')
  is(`echo hi > a.txt; echo ho >>b.txt 2>&1 && ls 2>/dev/null`, 'a.txt', 'b.txt')
  is(`npm test 2>&1 | tee out/log.txt | tail -5`, 'out/log.txt')
  is(`cat > notes.md <<'EOF'\nsed -i s/x/y/ other.ts\necho > wrong.txt\nEOF\ntouch b.ts`, 'b.ts', 'notes.md')
  is(`mv a.ts b.ts`, 'a.ts', 'b.ts', 'b.ts/a.ts')
  is(`rm -f a.ts && git rm -q b.ts`, 'a.ts', 'b.ts')
  is(`cd src && (cd deep && touch a.ts); touch b.ts`, 'src/b.ts', 'src/deep/a.ts')
  is(`bash -c "sed -i s/a/b/ c.ts"`, 'c.ts')
})

test('what only looks like it, or what only the shell knows', () => {
  is(`grep '>' a.ts`)
  is(`grep "x > y" a.ts | head`)
  is(`sed -i s/a/b/ $FILE *.ts "$DIR/a.ts"`)
  is(`for f in a b; do echo x > $f.txt; done`)
  is(`cd "$WHERE" && touch a.ts`)
  is(`echo done # > a.ts`)
  is(`node -e "console.log(1 > 0)"`)
  is(`cat a.ts < b.ts`)
})

test('PowerShell', () => {
  is(`Set-Content -Path src\\a.ts -Value 'x > y'`, 'src/a.ts')
  is(`Get-Content a.ts | Out-File -Encoding utf8 b.ts`, 'b.ts')
  is(`'x' | Set-Content c.ts`, 'c.ts')
  is(`Copy-Item a.ts -Destination b.ts`, 'b.ts', 'b.ts/a.ts')
  is(`New-Item -ItemType Directory src`)
})

test('short scripts', () => {
  is(`python - <<'EOF'\np = 'src/a.ts'\ns = open(p).read()\nopen(p, 'w').write(s.replace('a', 'b'))\nopen('b.txt').read()\nEOF`, 'src/a.ts')
  is(`python3 -c "open('a.txt','w').write('x')"`, 'a.txt')
  is(`python - <<'EOF'\nfrom pathlib import Path\np = Path('a.md')\np.write_text('x')\nPath("b.md").write_text('y')\nEOF`, 'a.md', 'b.md')
  is(`python - <<'EOF'\nfor p in ['a', 'b']:\n    open(p, 'w')\nEOF`)
  is(`node -e "require('fs').writeFileSync('a.json', '{}')"`, 'a.json')
  is(`cat <<'EOF'\nopen('a.txt','w')\nEOF`)
})

test('only what surely ran', () => {
  const sure = (command: string, ...want: string[]) => assert.deepEqual(names(command, true), want, command)
  sure(`npm test && sed -i s/a/b/ a.ts`, 'a.ts')
  sure(`grep -q x a.ts && sed -i s/a/b/ a.ts; echo done`)
  sure(`mkdir -p src && touch src/a.ts; echo done`, 'src/a.ts')
  sure(`test -f a.ts || touch a.ts`)
  sure(`if true; then touch a.ts; fi`)
  sure(`touch b.ts; if ls; then touch a.ts; fi`, 'b.ts')
  sure(`until [ -f x ]; do sleep 1; done; touch a.ts`, 'a.ts')
  sure(`for f in 1 2; do if ls; then touch b.ts; fi; done; echo x > a.ts`, 'a.ts')
  sure(`f() { touch a.ts; }; echo hi`)
  sure(`if ($x) { ls }; Set-Content a.ts 1`)
  sure(`if ($x) { Set-Content a.ts 1 }`)
})
