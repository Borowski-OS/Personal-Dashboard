# Wish list — backend step (needs Brad's Mac, clasp)

The page and Atlas are ready. The live Apps Script rejects the new tab ("bad tab"), so on the Mac:

1. In Code.js SCHEMA add: `Wishlist: ['Who','Item','Link','Price','Notes','Priority','Bought']` (creates the tab on setup/first write).
2. Chelsea's lock (the important part): in `chelseaRequest_`, leave `Wishlist` OUT of CHELSEA_READ_ / CHELSEA_WRITE_ so her login never receives it.
   Her tab is a gift surprise, so the whole tab stays hidden from her. If Brad wants Chelsea to see Brad's list, instead
   add Wishlist to CHELSEA_READ_ with a row filter that keeps only rows where Who starts with "Brad" (never send the Chelsea rows).
3. Allow `upsert` on Wishlist for Brad's role (it follows SCHEMA), then `clasp push` and redeploy the web app.
4. Seed rows (links blank until Brad sends them):
   - Who=Brad, Item=Looking Glass Go, Price=200, Priority=normal, Bought=No
   - Who=Chelsea, Item=Musubi, Price=150, Notes="Sold out; watching for it to come back around $150. Same store/page as the Looking Glass Go.", Priority=normal, Bought=No (Atlas can add it with lifeos_add_row once step 1 is live).
