import { test, expect } from "../fixtures";

test("changed terms require a fresh review and click; saved orders do not poll",async ({page,baseURL}) => {
  const id="a1234567-1234-4123-8123-123456789abc";
  let quotes=0, acceptances=0, checkouts=0;
  await page.route("**/api/products/book",route=>route.fulfill({json:{
    id:"book",slug:"book",title:"Book",summary:"Synthetic Book",type:"media",priceMinor:1299,
    currency:"USD",creatorName:"Writer",creatorSlug:"writer",reviews:[],
  }}));
  await page.route("**/api/account",route=>route.fulfill({json:{id:"buyer",name:"Buyer"}}));
  const orderReads:string[]=[];
  await page.route("**/api/orders**",async route=>{
    const request=route.request();
    const path=new URL(request.url()).pathname;
    if (request.method()==="GET") {
      orderReads.push(path);
      return route.fulfill({json:[{id,title:"Book",status:"pending"}]});
    }
    if (path.endsWith("/checkout")) {
      checkouts++;
      return route.fulfill({json:{id,status:"pending",url:"https://unapproved.invalid/checkout"}});
    }
    acceptances++;
    expect(request.postDataJSON()).toEqual({releaseId:"book", reviewRef:(acceptances===1?"a":"b").repeat(43)});
    if (acceptances===1) return route.fulfill({status:409,json:{code:"OFFER_CHANGED",error:"The offer changed. Review the current terms."}});
    return route.fulfill({status:201,json:{id,status:"pending",replayed:false}});
  });
  await page.route("**/api/offers/review",route=>{
    const n=++quotes;
    return route.fulfill({status:201,json:{reviewRef:(n===1?"a":"b").repeat(43),expiresAt:Date.now()+600000,
      offer:{offerId:"offer",releaseId:"book",creatorId:"creator",revision:n,releaseTitle:"Book",creatorDisplayName:"Writer",
        priceMinor:n===1?1299:1499,currency:"USD",publication:"published",qualification:"eligible",fulfillmentKind:"virtual"}}});
  });
  await page.goto(new URL("/product/book",baseURL).href);
  await page.getByRole("button",{name:"Review offer"}).click();
  await expect(page.getByText(/Total:.*12.99 USD/)).toBeVisible();
  expect(acceptances).toBe(0);
  await page.getByRole("button",{name:"Accept offer"}).click();
  await expect(page.getByText(/The offer changed/)).toBeVisible();
  expect(checkouts).toBe(0);
  await page.getByRole("button",{name:"Review offer"}).click();
  await expect(page.getByText(/Total:.*14.99 USD/)).toBeVisible();
  expect(acceptances).toBe(1);
  await page.getByRole("button",{name:"Accept offer"}).click();
  await expect(page.getByText(/Payment unconfirmed/)).toBeVisible();
  expect(checkouts).toBe(1);
  await page.getByRole("link",{name:"View orders"}).click();
  await expect(page.getByRole("region",{name:"Order details"}).getByText("Order reference: "+id)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region",{name:"Order details"}).getByText("Order reference: "+id)).toBeVisible();
  expect(new Set(orderReads)).toEqual(new Set(["/api/orders"]));
  expect(checkouts).toBe(1);
});
