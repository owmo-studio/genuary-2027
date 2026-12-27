import {interlace, pitchTest, type Job, type Reply} from './interlace';

// Large prints take a few seconds, so they're made off the main thread and the page keeps moving.
addEventListener('message', async ({data: job}: MessageEvent<Job>) => {
    const reply = (message: Reply) => postMessage(message);
    const progress = (done: number) => reply({done});
    try {
        reply(job.kind === 'print' ? await interlace(job.setup, job.sizes, job.views, progress) : await pitchTest(job.setup, job.sizes, progress));
    } catch (error) {
        reply({error: error instanceof Error ? error.message : String(error)});
    }
});
