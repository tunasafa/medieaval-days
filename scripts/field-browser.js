const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const { connect, fetchJson } = require('./perf-smoke');

// Local, isolated browser for the offline art bake and the WebGL smoke test.
module.exports = async function fieldBrowser(work) {
    const port = process.env.CDP_PORT || '9247', profile = '/tmp/medieval-field-' + process.pid;
    const chrome = process.env.CHROME_BIN || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
    const browser = spawn(chrome, ['--headless=new', '--no-first-run', '--disable-background-timer-throttling',
        '--window-size=1440,940', '--enable-unsafe-swiftshader', '--remote-debugging-port=' + port,
        '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
    let client;
    try {
        const tabs = await fetchJson('http://127.0.0.1:' + port + '/json/list');
        client = await connect(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
        const errors = [];
        client.on('Runtime.exceptionThrown', ({ exceptionDetails: e }) => errors.push(e.exception?.description || e.text));
        client.on('Runtime.consoleAPICalled', e => {
            if (e.type === 'error') errors.push(e.args.map(a => a.description || a.value).join(' '));
        });
        await client.send('Runtime.enable');
        await client.send('Page.enable');
        const run = async expression => {
            const result = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
            if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
            return result.result.value;
        };
        await work(client, run);
        if (errors.length) throw Error(errors.slice(0, 5).join('\n'));
    } finally {
        client?.close();
        const closed = browser.exitCode == null ? once(browser, 'exit') : null;
        browser.kill();
        await closed;
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
};
