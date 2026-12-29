import "./load-env";
import { getDb } from "../src/db";
import { seed } from "../src/db/seed";

await seed(getDb());
console.log("Demo products added");
