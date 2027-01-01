// ---- 1. Everybody shares, and one pays ----

=== m1_doc
常態管網維運稅課徵通知 #doc
一、為維持全流域管網正常運作，即日起課徵常態維運稅 15%。 #paper
二、適用對象：主井站。 #paper
三、其餘五站經評估免徵，稅率 0%。評估標準另案說明。 #paper
四、本通知一經送達，視同同意。 #paper
總流域治理議會　議會調度官 #seal
+ [簽收]
+ [簽收，附上意見]
  ~ objections = objections + 1
  意見欄請保持空白。 #council
- -> END

=== m1_brief
表我看了，就你這格不是零。 #zhou
六個站，五個零。 #lin
先做事啦。左下那座交流巡檢站是第七保留站在顧，不用你管。 #zhou
巡檢站的閥門，這一期根本沒人去轉過。九成把握。 #mist
換水代表再 <exchange> 秒就到。 #lin
-> END

=== m1_open
常態維運稅開始徵收。適用對象：1 站。 #audit
一進基地就先扣一成五。不要算，算了會氣死。 #zhou
-> END

=== m1_taxed
稅款已自動扣繳，視為您自願配合。 #audit
-> END

=== m1_vacant
交流巡檢站通報：負責人已核准離線休假。 #audit
請主井站就近支援。本案不另計工時。 #council
人真的跑了，門也沒關。 #zhou
派三個人守站，兩個人抽水。 #lin
-> END

=== m1_covered
巡檢站恢復運作。值班紀錄：第七保留站。 #audit
我們在這邊顧，簽到簽他們的。真會。 #zhou
-> END

=== m1_free
等一下，送到這站不用扣喔？ #zhou
帳掛在第七保留站名下，稅率零。 #lin
那就都送來這邊啊。 #zhou
-> END

=== m1_slipping
供水評鑑低於紅線，請主井站自行檢討。 #audit
-> END

=== m1_visit
換水代表已抵達，請保持微笑。 #council
再撐 <visit> 秒。 #lin
-> END

=== m1_won
交流圓滿成功。感謝第七保留站用心安排。 #council
好啦，沒事了。下次叫他們鑰匙留著。 #zhou
~ registry_access = true
-> END

=== m1_lost_hall
主堡沒了。 #lin
-> END

=== m1_lost_rating
評鑑不合格。檢討報告請於昨日下班前送達。 #audit
-> END

=== m1_evening
巡檢站的終端機還開著。 #lin
走那麼急，連帳號都忘了登出。 #zhou
全網維運名單在裡面。六個站，只有一站要繳稅。 #lin
這一欄是有人手動改的，九成把握。我先存一份。 #mist
值班紀錄還是空的。你要寫誰？ #zhou
+ [照實寫：老周的班]
  ~ ally_trust = ally_trust + 1
  一定會被退件啦。 #zhou
  退件也會有編號。 #lin
+ [先空著]
  也好，少寫一張。 #zhou
- -> END
