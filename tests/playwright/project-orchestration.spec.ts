import { expect, test } from "./fixtures";

test("BEEMAX queues a project and Mission Control reports missing execution services",async({page,request,baseURL})=>{
  const registrations=[["research-icv","research"],["analysis-icv","analysis"],["writer-icv","writing"],["review-icv","review"]] as const;
  for(const [id,role] of registrations) {
    const existing=await request.get(`/api/registry/icvs/${id}`,{headers:{Authorization:"Bearer dev-bypass"}});
    if(existing.status()===404) {
      const created=await request.post("/api/registry/icvs",{headers:{Authorization:"Bearer dev-bypass"},data:{id,name:`Synthetic ${role}`,role,domain:"global",supervisor:"governor"}});
      expect(created.status()).toBe(201);
      expect((await request.post(`/api/registry/icvs/${id}/activate`,{headers:{Authorization:"Bearer dev-bypass"}})).status()).toBe(200);
    } else {
      expect(existing.status()).toBe(200);
      const record=await existing.json();
      if(record.status==="inactive" || record.status==="suspended") expect((await request.post(`/api/registry/icvs/${id}/activate`,{headers:{Authorization:"Bearer dev-bypass"}})).status()).toBe(200);
      else expect(record.status).toBe("active");
    }
  }
  const name=`Synthetic Atlas ${Date.now()}`;
  await page.goto(new URL("/portal/bemax",baseURL).toString());
  await page.getByLabel("Ask BEEMAX").fill(`Create MAX-GAMES project: ${name}`);
  await page.getByRole("button",{name:"Send"}).click();
  await page.getByRole("region",{name:"Confirm project"}).getByRole("button",{name:"Create project"}).click();
  await expect(page.getByText(/Execution has not started/).first()).toBeVisible();
  await page.getByRole("link",{name:"View projects in Mission Control"}).click();
  await page.getByRole("button",{name,exact:true}).click();
  await expect(page.getByRole("heading",{name:`${name} · queued`})).toBeVisible();
  const proposal = page.locator("details").filter({ hasText: "BE-MAX proposal" });
  await proposal.locator("summary").click();
  await expect(proposal).toContainText("0/4 steps complete");
  await expect(proposal).toContainText("research-icv");
  await expect(proposal).toContainText("before deciding whether to start");
  await page.getByRole("button",{name:"Start project"}).click();
  await expect(page.getByRole("alert").filter({hasText:"Research source service is not configured"})).toBeVisible();
  await expect(page.getByRole("heading",{name:`${name} · queued`})).toBeVisible();
  await page.getByLabel("Review, retry or cancellation note").fill("Synthetic project cancellation");
  await page.getByRole("button",{name:"Cancel project"}).click();
  await expect(page.getByRole("heading",{name:`${name} · queued`})).toHaveCount(0);
  await expect(page.getByRole("button",{name,exact:true})).toHaveCount(0);
  await expect(proposal).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button",{name,exact:true})).toHaveCount(0);
});
