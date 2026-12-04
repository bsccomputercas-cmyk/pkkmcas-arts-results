let data = [];
let authToken = sessionStorage.getItem("pkkmcasAdminToken") || "";
let selectedId = null;
let pendingAction = null;
let editingItemId = null;
let unlocked = false;

const $ = id => document.getElementById(id);


// SAVE DATA
async function persist(){
  if(!authToken){
    alert("Please unlock admin access again.");
    return;
  }

  try {
    const response = await fetch("/api/data", {
      method: "PUT",
      headers: {
        "Content-Type":"application/json",
        "Authorization":"Bearer " + authToken
      },
      body: JSON.stringify({items:data})
    });

    if(response.status === 401){
      authToken="";
      sessionStorage.removeItem("pkkmcasAdminToken");
      unlocked=false;
      alert("Admin session expired. Please unlock again.");
      return;
    }

    if(!response.ok) throw new Error("Save failed");

    renderScoreboard();

  } catch(error) {
    alert("Could not save to the shared database. Check your internet connection and try again.");
  }
}


// TEAM SCOREBOARD
function renderScoreboard(){
  const groups=[
    ["1","1st Team","First Year"],
    ["2","2nd Team","Second Year"],
    ["3","3rd Team","Third Year"]
  ];

  const totals={"1":0,"2":0,"3":0};

  data.forEach(item=>{
    ["first","second","third"].forEach(place=>{
      const g=item[place+"Group"];
      const pts=Number(
        item[place+"Score"] ??
        ({first:5,second:3,third:1}[place])
      );

      if(g && totals[g]!==undefined && item[place]){
        totals[g]+=Number.isFinite(pts)?pts:0;
      }
    });
  });

  $("teamScores").innerHTML=groups.map(([id,title,year])=>
    `<div class="place">
      <div class="medal">🏆</div>
      <strong>${title} (${year})</strong>
      <div class="winner">${totals[id]} points</div>
    </div>`
  ).join("");
}


// HTML ESCAPE
function esc(s){
  return String(s ?? "").replace(/[&<>"']/g,c=>({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  }[c]));
}


// ADMIN PASSWORD
function askPassword(action){
  pendingAction=action;
  $("password").value="";
  $("passwordError").textContent="";
  $("passwordModal").style.display="flex";
  $("password").focus();
}

function authorized(action){
  if(unlocked){
    action();
    return;
  }

  askPassword(action);
}


// DISPLAY ARTS ITEMS
function renderItems(){
  const grid=$("itemsGrid");

  if(!data.length){
    grid.innerHTML='<div class="empty"><h3>No arts items added yet</h3><p>Use “Edit / Manage” to add your first item.</p></div>';
    return;
  }

  grid.innerHTML=data.map(item=>`
    <div class="item-card">
      <button class="item-open" data-open-id="${esc(item.id)}">
        <span class="tag">Arts item</span>
        <h3>${esc(item.name)}</h3>
      </button>
      <button class="delete-item" data-delete-id="${esc(item.id)}">
        🗑 Delete item
      </button>
    </div>
  `).join("");

  // Click an arts item: open congratulations every time.
  grid.querySelectorAll("[data-open-id]").forEach(btn=>{
    btn.addEventListener("click",()=>{
      openItem(btn.dataset.openId,true);
    });
  });

  // DELETE ITEM
  grid.querySelectorAll("[data-delete-id]").forEach(btn=>{
    btn.addEventListener("click",()=>{
      const id=btn.dataset.deleteId;

      authorized(()=>{
        const item=data.find(x=>x.id===id);
        if(!item)return;

        if(!confirm(`Delete "${item.name}" and its saved results? This cannot be undone.`))return;

        data=data.filter(x=>x.id!==id);

        persist();

        if(selectedId===id){
          showHome();
        } else {
          renderItems();
        }
      });
    });
  });
}


// OPEN ARTS ITEM
// showPopup is true only for an actual item click.
function openItem(id,showPopup=false){
  selectedId=id;

  const item=data.find(x=>x.id===id);
  if(!item)return;

  $("home").style.display="none";
  $("results").style.display="block";
  $("selectedTitle").textContent=item.name;
  $("resultForm").style.display="none";

  const teamNames={
    "1":"1st Team (First Year)",
    "2":"2nd Team (Second Year)",
    "3":"3rd Team (Third Year)"
  };

  const firstTeam=item.firstGroup
    ? teamNames[item.firstGroup]
    : "";

  $("congratsWinner").textContent=item.first || "Not announced";
  $("congratsTeam").textContent=firstTeam;

  $("congratsPoints").textContent=item.first
    ? Number(item.firstScore ?? 5)+" points"
    : "";

  $("podiums").innerHTML=[
    ["🥇","FIRST PLACE",item.first,"first"],
    ["🥈","SECOND PLACE",item.second,"second"],
    ["🥉","THIRD PLACE",item.third,"third"]
  ].map(([medal,label,name,p])=>{
    const g=item[p+"Group"];
    const team=g ? teamNames[g] : "";

    const points=Number(
      item[p+"Score"] ??
      ({first:5,second:3,third:1}[p])
    );

    return `
      <div class="place">
        <div class="medal">${medal}</div>
        <strong>${label}</strong>
        <div class="winner">${name ? esc(name) : "Not announced"}</div>
        <div>${team ? esc(team) : ""}</div>
        <div>${name ? points+" points" : ""}</div>
      </div>
    `;
  }).join("");

  // Show congratulations only after a real arts-item click.
  if(showPopup){
    showCongrats();
  }
}


// CONGRATULATIONS POPUP
function showCongrats(){
  const popup=$("congratsOverlay");

  popup.classList.remove("show");

  // Restart animation each time.
  void popup.offsetWidth;

  popup.classList.add("show");
}

function closeCongrats(){
  $("congratsOverlay").classList.remove("show");
}

$("congratsContinue").onclick=closeCongrats;
$("congratsClose").onclick=closeCongrats;


// BACK TO HOME
function showHome(){
  closeCongrats();

  $("results").style.display="none";
  $("home").style.display="block";

  renderItems();
}

$("backHome").onclick=showHome;


// ADD ARTS ITEM
$("topEdit").onclick=()=>authorized(()=>{
  $("managePanel").style.display="block";
  $("itemName").value="";
  editingItemId=null;

  $("formTitle").textContent="Add an Arts Item";
  $("saveItem").textContent="Add item";

  $("managePanel").scrollIntoView({behavior:"smooth"});
});

$("saveItem").onclick=()=>{
  const name=$("itemName").value.trim();

  if(!name){
    alert("Please enter an arts item name.");
    return;
  }

  if(editingItemId){
    const it=data.find(x=>x.id===editingItemId);
    if(it)it.name=name;

  } else {
    data.push({
      id:crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now()),
      name,
      first:"",
      second:"",
      third:""
    });
  }

  persist();

  $("managePanel").style.display="none";
  renderItems();
};

$("cancelManage").onclick=()=>{
  $("managePanel").style.display="none";
};


// EDIT RESULTS
$("editResults").onclick=()=>authorized(()=>{
  const item=data.find(x=>x.id===selectedId);
  if(!item)return;

  ["first","second","third"].forEach((p,i)=>{
    $(p).value=item[p]||"";
    $(p+"Group").value=item[p+"Group"]||"";
    $(p+"Score").value=item[p+"Score"] ?? [5,3,1][i];
  });

  $("resultForm").style.display="block";
  $("resultForm").scrollIntoView({behavior:"smooth"});
});


// SAVE RESULTS
$("saveResults").onclick=()=>{
  const item=data.find(x=>x.id===selectedId);
  if(!item)return;

  ["first","second","third"].forEach((p,i)=>{
    item[p]=$(p).value.trim();
    item[p+"Group"]=$(p+"Group").value;

    item[p+"Score"]=Math.max(
      0,
      Number($(p+"Score").value)||0
    );

    if(!item[p]){
      item[p+"Group"]="";
    }
  });

  persist();

  // Update results without showing congratulations again.
  openItem(selectedId,false);
};

$("cancelResults").onclick=()=>{
  $("resultForm").style.display="none";
};


// ADMIN LOGIN
$("unlock").onclick=async()=>{
  $("unlock").disabled=true;

  try {
    const response=await fetch("/api/login",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        password:$("password").value
      })
    });

    const result=await response.json();

    if(response.ok && result.token){
      authToken=result.token;

      sessionStorage.setItem(
        "pkkmcasAdminToken",
        authToken
      );

      unlocked=true;

      $("passwordModal").style.display="none";

      const fn=pendingAction;
      pendingAction=null;

      if(fn)fn();

    } else {
      $("passwordError").textContent=
        "Incorrect password. Please try again.";
    }

  } catch(error) {
    $("passwordError").textContent=
      "Could not connect. Please try again.";

  } finally {
    $("unlock").disabled=false;
  }
};

$("password").addEventListener("keydown",e=>{
  if(e.key==="Enter"){
    $("unlock").click();
  }
});

$("closeModal").onclick=()=>{
  $("passwordModal").style.display="none";
  pendingAction=null;
};


// LOAD SHARED DATA
async function refreshSharedData(){
  try {
    const response=await fetch("/api/data",{
      cache:"no-store"
    });

    if(!response.ok){
      throw new Error("Could not load shared data");
    }

    const result=await response.json();

    data=Array.isArray(result.items)
      ? result.items
      : [];

    renderItems();
    renderScoreboard();

    // Refresh the currently open results without a popup.
    if(
      selectedId &&
      $("results").style.display==="block" &&
      $("resultForm").style.display!=="block"
    ){
      openItem(selectedId,false);
    }

  } catch(error) {
    $("itemsGrid").innerHTML=
      '<div class="empty"><h3>Unable to load results</h3><p>Please check your internet connection and refresh.</p></div>';
  }
}


// WELCOME POPUP
// It is deliberately shown on every fresh page load.
function showWelcome(){
  $("welcomeOverlay").classList.add("show");
}

function closeWelcome(){
  $("welcomeOverlay").classList.remove("show");
}

$("welcomeContinue").onclick=closeWelcome;


// CLOSE POPUPS BY CLICKING OUTSIDE
$("welcomeOverlay").addEventListener("click",e=>{
  if(e.target===$("welcomeOverlay")){
    closeWelcome();
  }
});

$("congratsOverlay").addEventListener("click",e=>{
  if(e.target===$("congratsOverlay")){
    closeCongrats();
  }
});


// START WEBSITE
showWelcome();

refreshSharedData();

// Automatic refresh does not show congratulations.
setInterval(refreshSharedData,5000);
