# film-and-show-ratings

A web page that compares critics' and audience scores for films and shows, with search, filters, side-by-side comparison, a saved list, and a watched diary with your own ratings and notes. It is plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser.

## Files

- `index.html`: page and styles
- `app.js`: scoring, filters, lists and live search
- `seed.js`: the starter catalogue of films and shows

## Images and trailers

Each title links to its official trailer on YouTube, which plays inside the page. Stills are loaded from YouTube and belong to their studios.

## Score

Critics is the average of Rotten Tomatoes and Metacritic. Audience is the average of the Rotten Tomatoes audience score, IMDb and a social sample. The overall score is halfway between the two, plus half a point per award won, up to 3. Starter scores were gathered up to 28 December 2026.

## What needs Claude

"Get latest", "Update scores", Reddit and social sampling, the cinema finder, nearby showings with booking links, and direct free links only work when the page runs as a Claude artifact. Elsewhere, search, filters, comparing and links work on the starter catalogue, and lists, ratings and notes are saved in that browser only.

Ratings information courtesy of IMDb (https://www.imdb.com). Used with permission. IMDb's data files are for personal and non-commercial use.
