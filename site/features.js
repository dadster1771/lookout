// Every newer part of the app has a switch here. Change true to false and publish to take one out; nothing else breaks.
// Stores are switched the same way, by removing their entry from config/watches.json.
export const ON = {
  quiz: true, // the style quiz
  quickPicks: true, // one at a time, love it or leave it
  worn: true, // videos of people wearing it, on a piece's page
  outfits: true, // outfit ideas and saved looks
  lists: true, // named lists inside Saved
  occasions: true, // going out, work, vacation, wedding guest
  markedDown: true, // the "just marked down" row
  shopperRatings: true, // the "loved by other shoppers" row
  yourSay: true, // the page for likes, dislikes and wishes
  keepLooking: true, // save a search and see what matches on For You
  storeSizes: true, // a different size at one store
  sizeBack: true, // saved things say when your size sells out or comes back
  listBudget: true, // a budget for a list
  shopByColour: true, // colour dots on the Shop page
  storeVotes: true, // one-tap votes for the next store
};
