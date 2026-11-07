(() => {
 'use strict';
 const id=new URLSearchParams(location.search).get('payment');
 const status=document.getElementById('payment-status'),amount=document.getElementById('payment-amount'),button=document.getElementById('payment-refresh');
 const labels={paid:'تم التحقق من السداد بنجاح.',pending:'الدفع لم يتأكد بعد. إذا دفعت بالفعل، انتظر قليلًا ثم حدّث الحالة.',canceled:'طلب الدفع ملغى. تواصل معنا للمراجعة.',creating:'جارٍ تجهيز طلب الدفع.',reconcile_required:'طلب الدفع يحتاج مراجعة من فريق GROWZA. تواصل معنا قبل إعادة الدفع.'};
 async function refresh(){
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'')){status.textContent='رابط طلب الدفع غير صالح.';button.disabled=true;return;}
  button.disabled=true;status.textContent='جارٍ التحقق من الخادم…';
  try{
   const response=await fetch('/api/v1/payments/'+encodeURIComponent(id)+'/status',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(25000)});
   const result=await response.json();if(!response.ok||!labels[result.data?.status])throw new Error();
   status.textContent=result.data.review_required?'المعاملة تحتاج مراجعة إدارية. تواصل معنا قبل إعادة الدفع.':labels[result.data.status];
   amount.textContent=new Intl.NumberFormat('ar-SA',{style:'currency',currency:'SAR'}).format(result.data.amount_minor/100);
  }catch{status.textContent='تعذّر التحقق حاليًا. هذا لا يعني فشل السداد. تواصل معنا قبل إعادة الدفع.';}
  finally{button.disabled=false;}
 }
 button.addEventListener('click',refresh);void refresh();
})();
