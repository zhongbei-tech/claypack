#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

function resolveBundledTsc() {
    const candidates = [];
    if (process.env.COCOS_TSC) {
        candidates.push(process.env.COCOS_TSC);
    }
    candidates.push(
        '/Applications/Cocos/Creator/3.8.6/CocosCreator.app/Contents/Resources/resources/3d/engine/node_modules/typescript/bin/tsc',
    );
    const creatorRoot = '/Applications/Cocos/Creator';
    if (fs.existsSync(creatorRoot)) {
        for (const entry of fs.readdirSync(creatorRoot)) {
            candidates.push(
                path.join(
                    creatorRoot,
                    entry,
                    'CocosCreator.app/Contents/Resources/resources/3d/engine/node_modules/typescript/bin/tsc',
                ),
            );
        }
    }
    for (const candidate of candidates) {
        if (candidate && fs.existsSync(candidate)) {
            return candidate;
        }
    }
    throw new Error(
        'Could not locate Cocos Creator bundled tsc. Set COCOS_TSC env var to the typescript/bin/tsc path.',
    );
}

function collectFilesRecursive(dirPath) {
    if (!fs.existsSync(dirPath)) return [];
    const results = [];
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.git') {
            continue;
        }
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectFilesRecursive(full));
        } else if (entry.isFile()) {
            results.push(full);
        }
    }
    return results;
}

function step1SelfContainmentCheck() {
    console.log('\n[Step 1/3] Checking single-repo self-containment...');
    const forbiddenRef = ['..', 'shared'].join('/');
    const scanDirs = ['assets', 'tests', 'tools'].map(d => path.join(PROJECT_ROOT, d));
    const textExts = new Set([
        '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.py', '.sh', '.yml', '.yaml', '.md', '.txt', '.meta', '.scene',
    ]);

    let scanned = 0;
    const violations = [];
    for (const dir of scanDirs) {
        for (const file of collectFilesRecursive(dir)) {
            const ext = path.extname(file).toLowerCase();
            if (!textExts.has(ext)) continue;
            scanned += 1;
            const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
            lines.forEach((line, idx) => {
                if (line.includes(forbiddenRef)) {
                    violations.push(`${path.relative(PROJECT_ROOT, file)}:${idx + 1}`);
                }
            });
        }
    }

    if (violations.length > 0) {
        console.error(`FAIL: Found forbidden "${forbiddenRef}" reference(s):`);
        for (const v of violations) {
            console.error(`  - ${v}`);
        }
        return false;
    }

    console.log(`PASS: Scanned ${scanned} files across assets/, tests/, tools/ — 0 external shared references.`);
    return true;
}

function step2AssetsTypeCheck(tscPath, tempDir) {
    console.log('\n[Step 2/3] Running Cocos tsc --noEmit on assets/scripts/**/*.ts...');
    const cocosTsconfig = path.join(PROJECT_ROOT, 'temp/tsconfig.cocos.json');
    if (!fs.existsSync(cocosTsconfig)) {
        console.error(`FAIL: Missing ${path.relative(PROJECT_ROOT, cocosTsconfig)}. Open/build project in Cocos Creator first.`);
        return false;
    }

    const tsconfigAssetsPath = path.join(tempDir, 'tsconfig.assets.json');
    const cfg = {
        extends: path.join(PROJECT_ROOT, 'tsconfig.json'),
        compilerOptions: {
            noEmit: true,
            types: [
                path.join(PROJECT_ROOT, 'temp/declarations/cc'),
                path.join(PROJECT_ROOT, 'temp/declarations/cc.custom-macro'),
                path.join(PROJECT_ROOT, 'temp/declarations/jsb'),
                path.join(PROJECT_ROOT, 'temp/declarations/cc.env'),
            ],
        },
        include: [path.join(PROJECT_ROOT, 'assets/scripts/**/*.ts')],
    };
    fs.writeFileSync(tsconfigAssetsPath, JSON.stringify(cfg, null, 2), 'utf8');

    const res = spawnSync(process.execPath, [tscPath, '-p', tsconfigAssetsPath], {
        cwd: PROJECT_ROOT,
        encoding: 'utf8',
    });

    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);

    if (res.status !== 0) {
        console.error(`FAIL: tsc --noEmit exited with status ${res.status}.`);
        return false;
    }

    console.log('PASS: assets/scripts/**/*.ts compiled with 0 TypeScript errors.');
    return true;
}

function step3CompileAndRunTests(tscPath, tempDir) {
    console.log('\n[Step 3/3] Compiling pure TS modules + test suite and running node --test...');
    const outDir = path.join(tempDir, 'cjs-out');
    fs.mkdirSync(outDir, { recursive: true });

    const nodeTestDtsPath = path.join(tempDir, 'node-test.d.ts');
    fs.writeFileSync(
        nodeTestDtsPath,
        [
            "declare module 'node:test' {",
            '    export type TestFn = () => void | Promise<void>;',
            '    export function describe(name: string, fn: () => void | Promise<void>): void;',
            '    export function it(name: string, fn: TestFn): void;',
            '    export default function test(name: string, fn: TestFn): void;',
            '}',
            '',
        ].join('\n'),
        'utf8',
    );

    const engineNodeModules = path.resolve(path.dirname(tscPath), '..', '..');
    const typesDir = path.join(engineNodeModules, '@types');

    const sourceFiles = [
        path.join(PROJECT_ROOT, 'assets/scripts/types.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/GridModel.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/ItemCatalog.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/LevelData.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/RoomModel.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/ProgressionModel.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/UiTheme.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/LayoutMetrics.ts'),
        path.join(PROJECT_ROOT, 'assets/scripts/i18n.ts'),
        path.join(PROJECT_ROOT, 'tests/progression_and_hints.test.ts'),
    ];

    const tsconfigTestsPath = path.join(tempDir, 'tsconfig.tests.json');
    const cfg = {
        compilerOptions: {
            module: 'CommonJS',
            target: 'ES2020',
            lib: ['ES2020', 'DOM'],
            moduleResolution: 'Node',
            esModuleInterop: true,
            skipLibCheck: true,
            strict: false,
            noImplicitAny: false,
            rootDir: PROJECT_ROOT,
            outDir,
            ...(fs.existsSync(typesDir) ? { typeRoots: [typesDir], types: ['node'] } : {}),
        },
        files: [nodeTestDtsPath, ...sourceFiles],
    };
    fs.writeFileSync(tsconfigTestsPath, JSON.stringify(cfg, null, 2), 'utf8');

    const compileRes = spawnSync(process.execPath, [tscPath, '-p', tsconfigTestsPath], {
        cwd: PROJECT_ROOT,
        encoding: 'utf8',
    });
    if (compileRes.stdout) process.stdout.write(compileRes.stdout);
    if (compileRes.stderr) process.stderr.write(compileRes.stderr);

    if (compileRes.status !== 0) {
        console.error(`FAIL: Test compilation exited with status ${compileRes.status}.`);
        return false;
    }

    const compiledTestJs = path.join(outDir, 'tests/progression_and_hints.test.js');
    if (!fs.existsSync(compiledTestJs)) {
        console.error(`FAIL: Expected compiled test file not found: ${compiledTestJs}`);
        return false;
    }

    const testRes = spawnSync(process.execPath, ['--test', compiledTestJs], {
        cwd: PROJECT_ROOT,
        env: { ...process.env, CLAYPACK_ROOT: PROJECT_ROOT },
        encoding: 'utf8',
    });

    if (testRes.stdout) process.stdout.write(testRes.stdout);
    if (testRes.stderr) process.stderr.write(testRes.stderr);

    if (testRes.status !== 0) {
        console.error(`FAIL: node --test exited with status ${testRes.status}.`);
        return false;
    }

    console.log('PASS: All automated progression & smart hint tests passed.');
    return true;
}

function main() {
    console.log(`ClayPack Automated Verification Runner (${PROJECT_ROOT})`);
    const tscPath = resolveBundledTsc();
    console.log(`Using tsc: ${tscPath}`);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claypack-verify-'));
    try {
        const s1 = step1SelfContainmentCheck();
        const s2 = step2AssetsTypeCheck(tscPath, tempDir);
        const s3 = step3CompileAndRunTests(tscPath, tempDir);

        console.log('\n=== Verification Summary ===');
        console.log(`  1. Self-containment check : ${s1 ? 'PASS' : 'FAIL'}`);
        console.log(`  2. Assets tsc --noEmit    : ${s2 ? 'PASS' : 'FAIL'}`);
        console.log(`  3. Pure TS + node --test  : ${s3 ? 'PASS' : 'FAIL'}`);

        if (!s1 || !s2 || !s3) {
            process.exitCode = 1;
        }
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
}

main();
