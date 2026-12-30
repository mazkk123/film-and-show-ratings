# Film and show ratings

A web page that compares critics' and audience scores for films and shows: https://mazkk123.github.io/film-and-show-ratings/

It has search, combined filters, side-by-side comparison, best and worst rankings, trailers, nearby cinemas, a saved list, and a watched diary with your own ratings and notes. It is plain HTML, CSS and JavaScript with no accounts, keys or server.

## Files

- `index.html`: page and styles
- `app.js`: scoring, filters, lists, search and cinemas
- `wiki.js`: reads films and shows from Wikipedia and Wikidata, for both the page and the daily build
- `seed.js`: a small hand-checked starter catalogue
- `scripts/build.mjs`: builds `data/titles.json`
- `.github/workflows/refresh.yml`: runs the build every day and commits the result

To run it on your computer: `python3 -m http.server`, then open http://localhost:8000. To rebuild the catalogue: `node scripts/build.mjs` (Node 22).

## Score

Critics is the average of Rotten Tomatoes and Metacritic. Audience is the average of whichever exist of the Rotten Tomatoes audience score, IMDb, TVmaze and CinemaScore. The overall score is halfway between the two, plus half a point per award won, up to 3.

## Your data

Lists, ratings and notes stay in your browser. "Back up or move my lists" on the Saved and Watched pages copies them as a link.

## Sources

Facts, scores and summaries come from Wikipedia (CC BY-SA) and Wikidata (CC0). Show ratings and artwork come from TVmaze (CC BY-SA). Cinemas are © OpenStreetMap contributors (ODbL). Trailers, stills and posters belong to their studios. A few starting ratings are courtesy of IMDb, whose data is for personal and non-commercial use.
