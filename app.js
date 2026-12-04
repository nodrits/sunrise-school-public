/* Sunrise School System — public website logic.
   Talks to Supabase PostgREST with the PUBLIC anon key only.
   RLS: anon can read school_settings / classes / notices, insert
   admissions + certificate_requests, and call the two verify RPCs.
   No student data is ever readable from this site. */
(function () {
  "use strict";

  var SUPABASE_URL = "https://kzsbqbwazizzsqyewqvq.supabase.co";
  var ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt6c2JxYndheml6enNxeWV3cXZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzNzA2MDUsImV4cCI6MjExMTk0NjYwNX0.x6HuwpAAQfuyu-Xb3JPpCUrul2zs4hxZYmko4lRJtco";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function headers(extra) {
    var h = {
      apikey: ANON_KEY,
      Authorization: "Bearer " + ANON_KEY,
      "Content-Type": "application/json"
    };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }

  function sb(path, options) {
    return fetch(SUPABASE_URL + "/rest/v1/" + path, options || {}).then(function (r) {
      return r.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) { data = t; }
        if (!r.ok) {
          var err = new Error((data && data.message) || ("Request failed (" + r.status + ")"));
          err.status = r.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
    if (isNaN(d)) return iso;
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }

  /* ---------- Mobile menu ---------- */
  var menuBtn = document.getElementById("menuBtn");
  var mainNav = document.getElementById("mainNav");
  if (menuBtn) {
    menuBtn.addEventListener("click", function () {
      var open = mainNav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    mainNav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () { mainNav.classList.remove("open"); });
    });
  }

  /* ---------- Load classes + notices ---------- */
  function loadClasses() {
    return sb("classes?select=id,sort_order,monthly_fee&order=sort_order").then(function (rows) {
      var grid = document.getElementById("classGrid");
      var opts = rows.map(function (c) {
        return '<option value="' + esc(c.id) + '">' + esc(c.id) + "</option>";
      }).join("");
      var sel1 = document.getElementById("classSelect");
      var sel2 = document.getElementById("lookupClassSelect");
      if (sel1) sel1.innerHTML = '<option value="">Select class…</option>' + opts;
      if (sel2) sel2.innerHTML = '<option value="">Select class…</option>' + opts;
      if (grid) {
        grid.innerHTML = rows.map(function (c) {
          return '<div class="class-card"><strong>' + esc(c.id) +
            '</strong><span>One dedicated teacher</span>' +
            '<span class="fee">Rs ' + Number(c.monthly_fee).toLocaleString("en-PK") + ' / month</span></div>';
        }).join("");
      }
      return rows;
    }).catch(function () {
      var grid = document.getElementById("classGrid");
      if (grid) grid.innerHTML = "<p>Classes: Nursery to Class 10. Please contact the school office for details.</p>";
    });
  }

  function loadNotices() {
    return sb("notices?select=id,title,body,audience,notice_date&order=notice_date.desc").then(function (rows) {
      var list = document.getElementById("noticeList");
      if (!list) return;
      if (!rows || !rows.length) {
        list.innerHTML = "<p>No notices at the moment. Please check back soon.</p>";
        return;
      }
      list.innerHTML = rows.map(function (n) {
        var d = n.notice_date ? new Date(n.notice_date + "T00:00:00") : null;
        var day = d && !isNaN(d) ? d.getDate() : "•";
        var mon = d && !isNaN(d) ? MONTHS[d.getMonth()] : "";
        return '<article class="notice"><div class="notice-date"><strong>' + day + "</strong><span>" + mon + "</span></div>" +
          '<div><h3>' + esc(n.title) + "</h3><p>" + esc(n.body) + "</p>" +
          (n.audience && n.audience !== "All" ? '<span class="audience">' + esc(n.audience) + "</span>" : "") +
          "</div></article>";
      }).join("");
    }).catch(function () {
      var list = document.getElementById("noticeList");
      if (list) list.innerHTML = "<p>Notices could not be loaded right now. Please try again later.</p>";
    });
  }

  loadClasses();
  loadNotices();

  /* ---------- Enroll form ---------- */
  var enrollForm = document.getElementById("enrollForm");
  var enrollMsg = document.getElementById("enrollMsg");
  var enrollBtn = document.getElementById("enrollBtn");

  function setMsg(el, text, kind) {
    el.textContent = text;
    el.className = "form-msg" + (kind ? " " + kind : "");
  }

  function randomAppNo() {
    return "SUN-2026-" + String(Math.floor(1000 + Math.random() * 9000));
  }

  function submitAdmission(payload, triesLeft) {
    return sb("admissions", {
      method: "POST",
      headers: headers({ Prefer: "return=minimal" }),
      body: JSON.stringify(payload)
    }).catch(function (err) {
      // 409 = duplicate app_no (unique constraint) — regenerate and retry once.
      if (err.status === 409 && triesLeft > 0) {
        payload.app_no = randomAppNo();
        payload.id = "A" + Date.now().toString(36).toUpperCase();
        return submitAdmission(payload, triesLeft - 1);
      }
      throw err;
    });
  }

  if (enrollForm) {
    enrollForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      setMsg(enrollMsg, "", "");
      var fd = new FormData(enrollForm);
      var data = {};
      fd.forEach(function (v, k) { data[k] = String(v).trim(); });
      var required = ["student_name", "dob", "gender", "class_applied", "father_name", "phone", "parent_email"];
      for (var i = 0; i < required.length; i++) {
        if (!data[required[i]]) {
          setMsg(enrollMsg, "Please fill in all required (*) fields.", "error");
          return;
        }
      }
      if (!/^\S+@\S+\.\S+$/.test(data.parent_email)) {
        setMsg(enrollMsg, "Please enter a valid parent email address.", "error");
        return;
      }
      if (data.phone.replace(/\D/g, "").length < 10) {
        setMsg(enrollMsg, "Please enter a complete WhatsApp number.", "error");
        return;
      }
      enrollBtn.disabled = true;
      enrollBtn.textContent = "Submitting…";
      var payload = {
        id: "A" + Date.now().toString(36).toUpperCase(),
        app_no: randomAppNo(),
        student_name: data.student_name,
        dob: data.dob || null,
        gender: data.gender,
        class_applied: data.class_applied,
        father_name: data.father_name,
        phone: data.phone,
        parent_email: data.parent_email,
        prev_school: data.prev_school || null,
        address: data.address || null,
        status: "Pending",
        applied_date: new Date().toISOString().slice(0, 10)
      };
      submitAdmission(payload, 2).then(function (rows) {
        var appNo = (rows && rows[0] && rows[0].app_no) || payload.app_no;
        document.getElementById("appNoOut").textContent = appNo;
        enrollForm.classList.add("hidden");
        document.getElementById("enrollSuccess").classList.remove("hidden");
        document.getElementById("enrollSuccess").scrollIntoView({ behavior: "smooth", block: "center" });
      }).catch(function (err) {
        setMsg(enrollMsg, "Sorry — the application could not be submitted (" + (err.message || "network error") + "). Please try again or WhatsApp the school.", "error");
      }).finally(function () {
        enrollBtn.disabled = false;
        enrollBtn.textContent = "Submit Application";
      });
    });
    var again = document.getElementById("enrollAgain");
    if (again) again.addEventListener("click", function () {
      enrollForm.reset();
      document.getElementById("enrollSuccess").classList.add("hidden");
      enrollForm.classList.remove("hidden");
    });
  }

  /* ---------- Result / certificate request ---------- */
  var lookupForm = document.getElementById("lookupForm");
  var lookupMsg = document.getElementById("lookupMsg");
  var lookupBtn = document.getElementById("lookupBtn");

  if (lookupForm) {
    lookupForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      setMsg(lookupMsg, "", "");
      var fd = new FormData(lookupForm);
      var data = {};
      fd.forEach(function (v, k) { data[k] = String(v).trim(); });
      var required = ["roll_no", "student_name", "class_name", "request_type", "parent_name", "parent_phone"];
      for (var i = 0; i < required.length; i++) {
        if (!data[required[i]]) {
          setMsg(lookupMsg, "Please fill in all required (*) fields.", "error");
          return;
        }
      }
      if (data.parent_phone.replace(/\D/g, "").length < 10) {
        setMsg(lookupMsg, "Please enter a complete WhatsApp number.", "error");
        return;
      }
      lookupBtn.disabled = true;
      lookupBtn.textContent = "Verifying…";
      // Step 1: verify the child exists (roll no. + name + class) — no data leaks.
      sb("rpc/verify_student", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ p_roll: data.roll_no, p_name: data.student_name, p_class: data.class_name })
      }).then(function (rows) {
        if (!rows || !rows.length || !rows[0].found) {
          throw new Error("NOMATCH");
        }
        var student = rows[0];
        // Step 2: create the request for the principal to review.
        return sb("certificate_requests", {
          method: "POST",
          headers: headers({ Prefer: "return=minimal" }),
          body: JSON.stringify({
            student_id: student.student_id,
            student_name: student.student_name,
            roll_no: data.roll_no,
            request_type: data.request_type,
            parent_name: data.parent_name,
            parent_phone: data.parent_phone,
            parent_email: data.parent_email || null,
            status: "pending"
          })
        });
      }).then(function () {
        setMsg(lookupMsg, "Request submitted. The school will prepare the document and contact you on WhatsApp. Please keep your roll number safe.", "ok");
        lookupForm.reset();
      }).catch(function (err) {
        if (err.message === "NOMATCH") {
          setMsg(lookupMsg, "No student found with that roll number, name and class. Please check the details and try again — or contact the school office.", "error");
        } else {
          setMsg(lookupMsg, "Sorry — the request could not be submitted (" + (err.message || "network error") + "). Please try again.", "error");
        }
      }).finally(function () {
        lookupBtn.disabled = false;
        lookupBtn.textContent = "Submit Request";
      });
    });
  }

  /* ---------- Check request status ---------- */
  var statusForm = document.getElementById("statusForm");
  var statusMsg = document.getElementById("statusMsg");
  var statusBtn = document.getElementById("statusBtn");
  var statusResult = document.getElementById("statusResult");

  var TYPE_LABELS = {
    result_card: "Result Card",
    character_certificate: "Character Certificate",
    leaving_certificate: "Leaving Certificate"
  };
  var STATUS_LABELS = {
    pending: "Pending — the school is reviewing it",
    approved: "Approved — your certificate is ready, download it below",
    rejected: "Not approved — please contact the school",
    delivered: "Ready — the school will share the document with you"
  };

  if (statusForm) {
    statusForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      setMsg(statusMsg, "", "");
      statusResult.classList.add("hidden");
      statusResult.innerHTML = "";
      var roll = new FormData(statusForm).get("roll_no");
      roll = String(roll || "").trim();
      if (!roll) {
        setMsg(statusMsg, "Please enter a roll number.", "error");
        return;
      }
      statusBtn.disabled = true;
      statusBtn.textContent = "Checking…";
      sb("rpc/check_request_status", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ p_roll: roll })
      }).then(function (rows) {
        if (!rows || !rows.length) {
          setMsg(statusMsg, "No request found for this roll number yet.", "error");
          return;
        }
        var r = rows[0];
        var pillClass = r.status === "approved" ? "approved" : (r.status === "rejected" ? "rejected" : "");
        statusResult.innerHTML =
          "<p><strong>" + esc(r.student_name) + "</strong> · Roll " + esc(roll) + "</p>" +
          "<p>" + esc(TYPE_LABELS[r.request_type] || r.request_type) + "</p>" +
          "<p><span class=\"status-pill " + pillClass + "\">" + esc(r.status) + "</span></p>" +
          "<p>" + esc(STATUS_LABELS[r.status] || r.status) + "</p>" +
          "<p class=\"form-hint\">Requested on " + esc(fmtDate(r.requested_at)) + "</p>";
        if (r.status === "approved" && r.document_url) {
          statusResult.innerHTML +=
            "<p style=\"margin-top:12px\"><a class=\"btn btn-primary\" href=\"" + esc(r.document_url) + "\" target=\"_blank\" rel=\"noopener\">📥 Download Certificate (PDF)</a></p>";
        }
        statusResult.classList.remove("hidden");
      }).catch(function (err) {
        setMsg(statusMsg, "Could not check the status (" + (err.message || "network error") + "). Please try again.", "error");
      }).finally(function () {
        statusBtn.disabled = false;
        statusBtn.textContent = "Check Status";
      });
    });
  }
})();
