'use strict';

const { describe, it, mock, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { parseArgs, getCooloffConfig, DEFAULT_DAYS, DEFAULT_TYPE } = require('../index');

describe('parseArgs', () => {
    it('returns the defaults when no flags are given', () => {
        assert.deepEqual(parseArgs([]), {
            days: DEFAULT_DAYS,
            type: DEFAULT_TYPE,
            ignore: []
        });
    });

    it('ignores positional arguments that are not flags', () => {
        assert.deepEqual(parseArgs(['check', 'now']), {
            days: DEFAULT_DAYS,
            type: DEFAULT_TYPE,
            ignore: []
        });
    });

    it('parses the "--flag value" form', () => {
        const parsed = parseArgs(['--days', '14', '--type', 'minor']);
        assert.equal(parsed.days, 14);
        assert.equal(parsed.type, 'minor');
    });

    it('parses the "--flag=value" form', () => {
        const parsed = parseArgs(['--days=30', '--type=patch']);
        assert.equal(parsed.days, 30);
        assert.equal(parsed.type, 'patch');
    });

    it('accepts --days 0', () => {
        assert.equal(parseArgs(['--days', '0']).days, 0);
    });

    it('collects repeated --ignore flags', () => {
        assert.deepEqual(parseArgs(['--ignore', 'react', '--ignore', 'vue']).ignore, [
            'react',
            'vue'
        ]);
    });

    it('splits a comma-separated --ignore list and trims each name', () => {
        assert.deepEqual(parseArgs(['--ignore', ' react , react-dom ,vue ']).ignore, [
            'react',
            'react-dom',
            'vue'
        ]);
    });

    it('combines repeated and comma-separated --ignore values', () => {
        assert.deepEqual(parseArgs(['--ignore=a,b', '--ignore', 'c']).ignore, [
            'a',
            'b',
            'c'
        ]);
    });

    it('drops an --ignore flag with no value', () => {
        assert.deepEqual(parseArgs(['--ignore']).ignore, []);
    });

    describe('invalid input', () => {
        afterEach(() => mock.restoreAll());

        function stubExit() {
            mock.method(console, 'error', () => {});
            return mock.method(process, 'exit', () => {
                throw new Error('process.exit');
            });
        }

        it('exits on a non-integer --days value', () => {
            const exit = stubExit();
            assert.throws(() => parseArgs(['--days', 'soon']), /process\.exit/);
            assert.deepEqual(exit.mock.calls[0].arguments, [1]);
        });

        it('exits on a negative --days value', () => {
            const exit = stubExit();
            assert.throws(() => parseArgs(['--days', '-3']), /process\.exit/);
            assert.deepEqual(exit.mock.calls[0].arguments, [1]);
        });

        it('exits on an unknown --type value', () => {
            const exit = stubExit();
            assert.throws(() => parseArgs(['--type', 'major']), /process\.exit/);
            assert.deepEqual(exit.mock.calls[0].arguments, [1]);
        });
    });

    describe('overrides (from "cooloff" config)', () => {
        it('uses the override values when no matching flag is given', () => {
            assert.deepEqual(parseArgs([], { days: 10, type: 'minor', ignore: ['typescript'] }), {
                days: 10,
                type: 'minor',
                ignore: ['typescript']
            });
        });

        it('lets a --days flag win over the override', () => {
            assert.equal(parseArgs(['--days', '3'], { days: 10 }).days, 3);
        });

        it('lets a --type flag win over the override', () => {
            assert.equal(parseArgs(['--type', 'patch'], { type: 'minor' }).type, 'patch');
        });

        it('lets a --ignore flag replace the override entirely', () => {
            assert.deepEqual(
                parseArgs(['--ignore', 'eslint'], { ignore: ['typescript', 'react'] }).ignore,
                ['eslint']
            );
        });

        it('does not mutate the overrides.ignore array it was given', () => {
            const overrides = { ignore: ['typescript'] };
            parseArgs(['--ignore', 'eslint'], overrides);
            assert.deepEqual(overrides.ignore, ['typescript']);
        });
    });
});

describe('getCooloffConfig', () => {
    it('returns an empty object when there is no "cooloff" field', () => {
        assert.deepEqual(getCooloffConfig({}), {});
        assert.deepEqual(getCooloffConfig({ cooloff: null }), {});
        assert.deepEqual(getCooloffConfig({ cooloff: 'nope' }), {});
    });

    it('reads days, type and ignore from package.json', () => {
        assert.deepEqual(
            getCooloffConfig({ cooloff: { days: 10, type: 'minor', ignore: ['typescript', 'eslint'] } }),
            { days: 10, type: 'minor', ignore: ['typescript', 'eslint'] }
        );
    });

    it('only returns the fields that are present', () => {
        assert.deepEqual(getCooloffConfig({ cooloff: { days: 5 } }), { days: 5 });
    });

    it('trims ignore entries and accepts a single string', () => {
        assert.deepEqual(getCooloffConfig({ cooloff: { ignore: ' typescript ' } }), { ignore: ['typescript'] });
    });

    describe('invalid input', () => {
        afterEach(() => mock.restoreAll());

        function stubExit() {
            mock.method(console, 'error', () => {});
            return mock.method(process, 'exit', () => {
                throw new Error('process.exit');
            });
        }

        it('exits on a non-integer cooloff.days value', () => {
            const exit = stubExit();
            assert.throws(() => getCooloffConfig({ cooloff: { days: 'soon' } }), /process\.exit/);
            assert.deepEqual(exit.mock.calls[0].arguments, [1]);
        });

        it('exits on an unknown cooloff.type value', () => {
            const exit = stubExit();
            assert.throws(() => getCooloffConfig({ cooloff: { type: 'major' } }), /process\.exit/);
            assert.deepEqual(exit.mock.calls[0].arguments, [1]);
        });
    });
});
