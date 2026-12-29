import { bars, button, field, here, page, row, text, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.odysee.tv/category-uploading/category-textuploads/uploading/', 'https://help.odysee.tv/category-uploading/category-fileuploads/settings/'],
  steps: [
    ...takeText('title'),
    { text: 'For a text, click the quill next to the search bar.', url: 'https://odysee.com/', note: 'For a video, use the upload button beside it and choose the file.', unsure: 'where exactly the upload button is.', pic: page('odysee.com', row(text('Search'), here(button('Quill')), button('Upload')), bars(3)) },
    { text: 'Paste the title under “Title”.', note: 'Odysee makes the “URL” from it.', pic: page('odysee.com', here(field('Title', 'Your title')), field('URL', 'your-title'), field('Body')) },
    { text: 'Paste the text under “Body”, or under “Description” for a video.', pic: page('odysee.com', field('Title', 'Your title'), here(field('Body', 'Your text')), field('Tags')) },
    { text: 'For a video, add a “Thumbnail”.', pic: page('odysee.com', here(field('Thumbnail', '1280 × 720')), field('Tags')) },
    { text: 'Add up to five “Tags” and choose the “Language”.', pic: page('odysee.com', here(field('Tags', 'devlog')), here(field('Language', 'English'))) },
    { text: 'Publish it.', unsure: 'the name of the button.', pic: page('odysee.com', field('Tags', 'devlog'), here(button('Upload'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'A network error', fix: 'Wait a few minutes and look under “Uploads” before you try again. It may be there already.' },
    { see: 'It’s on the wrong channel', fix: 'Choose the channel at the top of the form before you publish.' }
  ]
} satisfies Guide as Guide
