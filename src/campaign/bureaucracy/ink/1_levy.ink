// ---- 1. Everybody shares, and one pays ----

=== m1_doc
常態管網維運稅課徵通知 #doc
一、為維持全流域管網正常運作，即日起課徵常態維運稅 15%。 #paper
二、適用對象：主井站。 #paper
三、其餘五站經評估不適用，稅率 0%。評估標準另案說明。 #paper
四、本通知送達即視同同意。 #paper
總流域治理議會　議會調度官 #seal
+ [簽收]
+ [簽收，附上意見]
  ~ objections = objections + 1
  意見欄僅供留白使用。 #council
- -> END

=== m1_brief
看到表了。就你這格不是零。 #zhou
六站，五個零。 #lin
先上工。左下那座交流巡檢站歸第七保留站顧，不用你管。 #zhou
巡檢站的閥整期沒轉過，九成把握。 #mist
換水代表再 <exchange> 秒就到。 #lin
-> END

=== m1_open
常態維運稅已啟用。適用對象：1 站。 #audit
進基地就先扣一成五。別算，算了會生氣。 #zhou
-> END

=== m1_taxed
已課徵。感謝您自願配合。 #audit
-> END

=== m1_vacant
交流巡檢站通報：負責人已核准離線休假。 #audit
請主井站就近支援。本案不另計工時。 #council
人真的走了，門都沒關。 #zhou
三個人守站，兩個人抽水。 #lin
-> END

=== m1_covered
巡檢站恢復運作。值班紀錄：第七保留站。 #audit
做的是我們，簽到的是那一站。行。 #zhou
-> END

=== m1_free
等等，送進這座站不用扣？ #zhou
帳掛在第七保留站名下。零。 #lin
那就往這邊送。 #zhou
-> END

=== m1_slipping
供水評鑑低於紅線，請主井站自行檢討。 #audit
-> END

=== m1_visit
換水代表已抵達，請保持微笑。 #council
還要撐 <visit> 秒。 #lin
-> END

=== m1_won
交流圓滿。感謝第七保留站的精心安排。 #council
收工。下次叫他們把鑰匙留著。 #zhou
~ registry_access = true
-> END

=== m1_lost_hall
主堡沒了。 #lin
-> END

=== m1_lost_rating
評鑑不及格。檢討報告請於昨日前送達。 #audit
-> END

=== m1_evening
巡檢站的終端還登入著。 #lin
他們走太急，帳號沒登出。 #zhou
全網維運名單。六站，課稅的只有一站。 #lin
欄位是手動改的，九成把握。我先存一份。 #mist
值班紀錄還空著。你要寫誰？ #zhou
+ [照實寫：老周的班]
  ~ ally_trust = ally_trust + 1
  會被退件吧。 #zhou
  退件也有編號。 #lin
+ [先空著]
  也好，省一張表。 #zhou
- -> END
