import { button, field, here, page, title, toggle, POSTED, saySo, throughService, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://www.tiktok.com/support/faq_detail?id=7581826684085606968&category=web_posts', 'https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content'],
  before: 'We could only read this platform’s help through a search, so a name can be a little different on your screen.',
  steps: [
    ...takeText(),
    { text: 'Click “Select video” and choose the file.', url: 'https://www.tiktok.com/upload', note: 'If TikTok asks, sign in first and then open the page from Switchboard again.', pic: page('tiktok.com/upload', title('Upload'), here(button('Select video'))) },
    { text: 'Paste the text as the description.', unsure: 'the names on this page. TikTok’s help only describes them for the phone.', pic: page('tiktok.com/upload', here(field('Description', 'Your text')), field('Who can watch this video', 'Everyone')) },
    { text: 'Choose who can see it.', pic: page('tiktok.com/upload', field('Description', 'Your text'), here(field('Who can watch this video', 'Everyone'))) },
    { text: 'If it was made or changed a lot with AI, turn on the setting “AI-generated content”.', note: 'If it advertises something, say so in TikTok’s own setting for that.', pic: page('tiktok.com/upload', here(toggle('AI-generated content', true))) },
    { text: 'Click “Post”.', pic: page('tiktok.com/upload', toggle('AI-generated content', true), here(button('Post'))) },
    saySo
  ],
  through: throughService('TikTok'),
  works: POSTED,
  problems: [
    { see: 'The upload stops', fix: 'Try another connection. TikTok uploads the whole video, so a large one takes a while.' },
    { see: 'Only you can see the video', fix: 'Check who can watch it, in the settings of the video.' }
  ]
} satisfies Guide as Guide
