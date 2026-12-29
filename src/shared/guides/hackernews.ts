import { bars, button, field, here, link, page, row, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://news.ycombinator.com/newsguidelines.html', 'https://news.ycombinator.com/showhn.html', 'https://news.ycombinator.com/newsfaq.html'],
  before: 'Hacker News allows no text by an AI, so nobody in the studio writes one. The words are yours.',
  steps: [
    { text: 'Sign in to Hacker News: click “login” at the top right.', url: 'https://news.ycombinator.com/login', pic: page('news.ycombinator.com', row(link('new'), link('ask'), link('show'), link('submit'), here(link('login'))), bars(4)) },
    { text: 'Click “submit” in the bar at the top.', url: 'https://news.ycombinator.com/submit', pic: page('news.ycombinator.com', row(link('new'), link('ask'), link('show'), here(link('submit'))), bars(4)) },
    { text: 'Write the title yourself.', note: 'If people can try your work right away, start with “Show HN:”. No praise and no capitals for effect.', pic: page('news.ycombinator.com/submit', here(field('title', 'Show HN: …')), field('url'), field('text')) },
    { text: 'Add the address of your work under “url”.', note: 'For a question, leave it empty and write under “text”.', pic: page('news.ycombinator.com/submit', field('title', 'Show HN: …'), here(field('url', 'https://yourgame.example')), field('text')) },
    { text: 'Click “submit”.', pic: page('news.ycombinator.com/submit', field('title', 'Show HN: …'), field('url', 'https://yourgame.example'), here(button('submit'))) }
  ],
  works: 'Your post is on the page “new”. Stay around for the questions.',
  problems: [
    { see: 'The post doesn’t show up for others', fix: 'New accounts and some sites are filtered. Write to the address at the bottom of the page instead of posting it again.' },
    { see: 'Somebody says it isn’t a “Show HN”', fix: 'A blog post, a newsletter or a sign-up page isn’t one. Post it as a normal link.' }
  ]
} satisfies Guide as Guide
