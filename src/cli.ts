#!/usr/bin/env node
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { processDirectory } from './index.js';

const argv = await yargs(hideBin(process.argv))
  .option('in', { type: 'string', demandOption: true, describe: 'Input dir with HTML files' })
  .option('base', { type: 'string' })
  .option('siteName', { type: 'string' })
  .option('author', { type: 'string' })
  .option('defaultImage', { type: 'string' })
  .option('lang', { type: 'string', default: 'en', describe: 'Content language: en, zh-CN, zh (auto-detect if not specified)' })
  .option('type', { type: 'string', default: 'Article' })
  .option('maxDesc', { type: 'number', default: 160 })
  .option('skipIfCanonical', { type: 'boolean', default: false })
  .option('force', { type: 'boolean', default: false })
  .option('backup', { type: 'boolean', default: false })
  .option('dryRun', { type: 'boolean', default: false })
  .option('verbose', { type: 'boolean', default: false })
  .option('concurrency', { type: 'number', default: 4 })
  .option('model', { type: 'string', default: 'gpt-4.1-mini' })
  .option('temperature', { type: 'number', default: 0.2 })
  .strict()
  .help()
  .parse();

await processDirectory({
  inDir: argv.in!,
  base: argv.base,
  siteName: argv.siteName,
  author: argv.author,
  defaultImage: argv.defaultImage,
  lang: argv.lang as any,
  type: argv.type as any,
  maxDesc: argv.maxDesc!,
  skipIfCanonical: argv.skipIfCanonical!,
  force: argv.force!,
  backup: argv.backup!,
  dryRun: argv.dryRun!,
  verbose: argv.verbose!,
  concurrency: argv.concurrency!,
  model: argv.model as string,
  temperature: argv.temperature!,
});
