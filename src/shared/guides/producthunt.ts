import { bars, box, button, field, here, page, row, text, title, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.producthunt.com/en/articles/479557-how-to-post-a-product', 'https://help.producthunt.com/en/articles/17834537-4-build-your-product-page'],
  steps: [
    ...takeText('title'),
    { text: 'Sign in with your personal account and click “Submit” at the top right.', url: 'https://www.producthunt.com/', note: 'A new account has to get access to posting first.', pic: page('producthunt.com', row(text('Search'), here(button('Submit'))), bars(3)) },
    { text: 'Paste the link to your product and click “Get started”.', note: 'The direct address, not a shortened one.', pic: page('producthunt.com', title('Submit a product'), here(field('Link to the product', 'https://yourgame.example')), button('Get started')) },
    { text: 'Type the name, and paste the title as the “Tagline”.', pic: page('producthunt.com', field('Name', 'Tiny Farm'), here(field('Tagline', 'Your title')), field('Description')) },
    { text: 'Paste the text as the “Description”.', pic: page('producthunt.com', field('Name', 'Tiny Farm'), field('Tagline', 'Your title'), here(field('Description', 'Your text'))) },
    { text: 'Click the “Logo” box and add a square picture.', note: '240 × 240 pixels, up to 2 MB.', pic: page('producthunt.com', title('Tiny Farm'), here(button('Logo')), button('Add links')) },
    { text: 'Drop at least one picture of the product into the media box.', note: '1270 × 760 pixels works best.', pic: page('producthunt.com', title('Launch media'), here(box(text('Drop your pictures here')))) },
    { text: 'Click “Add launch tags” and choose up to three.', pic: page('producthunt.com', title('Launch media'), row(button('Pricing'), here(button('Add launch tags')))) },
    { text: 'Write the first comment in your own words.', note: 'Product Hunt may remove comments by an AI.', pic: page('producthunt.com', title('Launch team'), here(field('First comment', 'Why you made it'))) },
    { text: 'When the list says “Your page is ready to schedule”, click “Schedule launch” and pick the day.', note: 'If something is still missing, use “Create draft”.', pic: page('producthunt.com', text('Your page is ready to schedule'), button('Create draft'), here(button('Schedule launch'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'There’s no “Submit”', fix: 'Your account is new, or a company account. Use a personal one and ask for access to posting.' },
    { see: '“Schedule launch” can’t be clicked', fix: 'Something required is missing. “Before you launch” at the right says what.' }
  ]
} satisfies Guide as Guide
